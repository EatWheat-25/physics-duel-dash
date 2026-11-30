"use client";

// The seller's photos on a listing page: one large photo, with small
// thumbnails underneath to switch between them when there is more than one.

import { useState } from "react";

export function ListingPhotos({ images, name }: { images: string[]; name: string }) {
  const [current, setCurrent] = useState(0);

  return (
    <div className="flex h-full flex-col bg-surface">
      <a
        href={images[current]}
        target="_blank"
        rel="noopener"
        className="relative block aspect-square w-full overflow-hidden sm:aspect-auto sm:flex-1"
        aria-label="Open photo full size"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- seller photos from storage */}
        <img
          src={images[current]}
          alt={name}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </a>
      {images.length > 1 && (
        <div className="grid grid-cols-4 gap-1.5 p-1.5">
          {images.map((src, index) => (
            <button
              key={src}
              type="button"
              onClick={() => setCurrent(index)}
              aria-label={`Show photo ${index + 1}`}
              aria-pressed={index === current}
              className={`aspect-square overflow-hidden rounded-sm border-2 ${
                index === current ? "border-brand" : "border-transparent opacity-70 hover:opacity-100"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- seller photos from storage */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
