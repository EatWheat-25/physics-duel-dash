// A company's logo, or the first letter of its name when it has none.

export function logoUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/company-logos/${path}`;
}

export function CompanyLogo({
  name,
  logo,
  className = "",
}: {
  name: string;
  /** Storage path of the logo, if the company uploaded one. */
  logo?: string | null;
  /** Size, shape and text size, e.g. "h-11 w-11 rounded-full text-lg". */
  className?: string;
}) {
  if (logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- logos from storage, any size
      <img
        src={logoUrl(logo)}
        alt={`${name} logo`}
        className={`shrink-0 border border-line bg-white object-contain p-0.5 ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-black font-semibold text-white ${className}`}
    >
      {name[0]}
    </span>
  );
}
