"use client";

import { useEffect, useRef } from "react";

/**
 * Fades and slides its children up the first time they scroll into view.
 * The motion itself lives in globals.css (.reveal); this only switches it on.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  /** Milliseconds to wait, for staggering items in a row. */
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          element.classList.add("is-visible");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`reveal ${className}`}
      style={delay ? ({ "--reveal-delay": `${delay}ms` } as React.CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

/** A whole number that counts up from zero when the page loads. */
export function CountUp({ value }: { value: number }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="count-up"
        style={{ "--count-to": value } as React.CSSProperties}
      />
      <span className="sr-only">{value}</span>
    </>
  );
}
