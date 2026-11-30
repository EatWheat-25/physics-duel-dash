// Shrinks a photo in the browser before it is uploaded, so sellers can pick
// any picture straight from their phone. Large photos are scaled down and
// saved as JPEG; formats the upload doesn't accept (such as iPhone HEIC)
// are converted when the browser can open them.

const TARGET_BYTES = 1.5 * 1024 * 1024;

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      // Respects the phone's rotation so photos aren't saved sideways.
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Fall through to the <img> route, which some browsers handle better.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/**
 * Returns a JPEG no wider or taller than `maxSide` pixels and, where
 * possible, under about 1.5 MB. Small JPEG, PNG and WebP files keep their
 * size and format. Throws if the browser cannot open the image at all.
 */
export async function shrinkImage(file: File, maxSide = 1600): Promise<File> {
  const alreadyFine =
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= TARGET_BYTES;
  // Copied into memory now. On Android a photo picked from the gallery can
  // become unreadable by the time the form is sent, and the upload fails.
  if (alreadyFine) return new File([await file.arrayBuffer()], file.name, { type: file.type });

  const image = await decode(file);
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot resize photos.");
  // White behind transparent PNGs, since JPEG has no transparency.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ("close" in image) image.close();

  let blob: Blob | null = null;
  for (const quality of [0.82, 0.7, 0.55]) {
    blob = await toBlob(canvas, quality);
    if (blob && blob.size <= TARGET_BYTES) break;
  }
  if (!blob) throw new Error("This photo could not be prepared.");
  const name = file.name.replace(/\.[^.]+$/, "") || "photo";
  return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
}
