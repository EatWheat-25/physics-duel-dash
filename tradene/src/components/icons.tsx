// Line icons drawn in one consistent style (24px grid, 1.6 stroke).

const categoryPaths: Record<string, React.ReactNode> = {
  "Alkalis & Acids": (
    <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.6 15h8.8" />
  ),
  "Solvents & Glycols": (
    <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" />
  ),
  Surfactants: (
    <>
      <circle cx="9" cy="14" r="5" />
      <circle cx="17" cy="7" r="3" />
      <circle cx="18.5" cy="17" r="1.5" />
    </>
  ),
  "Pigments & Fillers": (
    <path d="M4 4h7v13.5a3.5 3.5 0 0 1-7 0V4zM11 9.5l5-5 4 4-9.2 9.2M12 20h8v-6h-2.5M7.5 17.5h.01" />
  ),
  "Food & Pharma Ingredients": (
    <path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7l-7 7zM7 10l7 7" />
  ),
  "Water Treatment": (
    <path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />
  ),
  Oleochemicals: <path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14zM5 19l8-8" />,
  "Salts & Minerals": (
    <path d="M6.5 4h11L21 9l-9 11L3 9l3.5-5zM3 9h18M9.5 9L12 20l2.5-11L12 4 9.5 9z" />
  ),
};

const fallbackPath = <path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9L12 3z" />;

export function CategoryIcon({
  category,
  className = "h-5 w-5",
}: {
  category: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {categoryPaths[category] ?? fallbackPath}
    </svg>
  );
}

export function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path
        d="M3.5 8.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
