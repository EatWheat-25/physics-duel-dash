// Shared form pieces so every form in the app looks the same.

export const inputClass =
  "h-11 w-full rounded-md border border-line-strong bg-white px-3 text-ink placeholder:text-muted focus:border-brand focus:outline-none disabled:bg-surface";

export const primaryButtonClass =
  "inline-flex h-11 items-center justify-center rounded-full bg-brand px-5 font-medium text-white hover:bg-brand-dark disabled:opacity-50";

export const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-full border border-line-strong px-4 text-sm font-medium text-ink hover:bg-surface disabled:opacity-50";

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: "info" | "warning" | "error";
  children: React.ReactNode;
}) {
  const tones = {
    info: "bg-brand-tint text-brand-dark",
    warning: "bg-notice-tint text-notice",
    error: "bg-danger-tint text-danger",
  };
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-md px-3 py-2.5 text-sm ${tones[tone]}`}
    >
      {children}
    </p>
  );
}
