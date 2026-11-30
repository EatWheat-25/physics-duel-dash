"use client";

import { useEffect, useId, useRef, useState } from "react";

export type ChartPoint = {
  /** ISO day, for example 2026-11-11. */
  day: string;
  value: number;
  low?: number | null;
  high?: number | null;
  /** Extra line for the tooltip, for example "3 suppliers". */
  note?: string;
};

const HEIGHT = 260;
const PAD = { top: 16, right: 64, bottom: 30, left: 56 };
const DAY_MS = 86_400_000;

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);

function dateLabel(ms: number, withYear = false) {
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

/** Round, evenly spaced axis values covering the data. */
function niceTicks(min: number, max: number, count = 4) {
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const rough = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= max + step * 0.999; value += step) {
    ticks.push(Number(value.toFixed(6)));
  }
  return ticks;
}

/**
 * A single-series price line. With `step`, each value is held until the next
 * point (a listed price stays in force until it changes); without it, points
 * are joined directly (separate observations).
 */
type PriceChartProps = {
  points: ChartPoint[];
  step: boolean;
  /** ISO day to carry the last value forward to (stepped charts). */
  until?: string;
  format: (value: number) => string;
  /** Accessible description, for example "Average listed price of Caustic Soda". */
  label: string;
};

export function PriceChart(props: PriceChartProps) {
  const wrap = useRef<HTMLDivElement>(null);
  // Unknown until measured, so the chart never draws wider than its box.
  const [width, setWidth] = useState<number | null>(null);

  useEffect(() => {
    const element = wrap.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={wrap} className="relative" style={{ minHeight: HEIGHT }}>
      {width !== null && props.points.length > 0 && <Plot {...props} width={width} />}
    </div>
  );
}

function Plot({ points, step, until, format, label, width }: PriceChartProps & { width: number }) {
  const [active, setActive] = useState<number | null>(null);
  const clipId = useId();

  const first = dayMs(points[0].day);
  const lastPoint = points[points.length - 1];
  // Give a lone point a little room either side so it is not on the axis.
  const end = Math.max(until ? dayMs(until) : dayMs(lastPoint.day), dayMs(lastPoint.day));
  const x0 = end === first ? first - DAY_MS : first;
  const x1 = end === first ? first + DAY_MS : end;

  const values = points.flatMap((p) => [p.value, p.low ?? p.value, p.high ?? p.value]);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];

  const innerW = width - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (ms: number) => PAD.left + ((ms - x0) / (x1 - x0)) * innerW;
  const y = (value: number) => PAD.top + (1 - (value - y0) / (y1 - y0)) * innerH;

  // Path through the points; a stepped path holds each value to the next day.
  const trace = (pick: (p: ChartPoint) => number) => {
    let path = "";
    points.forEach((point, index) => {
      const px = x(dayMs(point.day));
      const py = y(pick(point));
      if (index === 0) path += `M${px},${py}`;
      else path += step ? `H${px}V${py}` : `L${px},${py}`;
    });
    if (step && end > dayMs(lastPoint.day)) path += `H${x(end)}`;
    return path;
  };

  const hasBand = points.some(
    (p) => p.low != null && p.high != null && p.low !== p.high,
  );
  let band = "";
  if (hasBand) {
    const upper = trace((p) => p.high ?? p.value);
    // Walk back along the lower edge to close the shape.
    let lower = "";
    const endX = step && end > dayMs(lastPoint.day) ? x(end) : x(dayMs(lastPoint.day));
    lower += `L${endX},${y(lastPoint.low ?? lastPoint.value)}`;
    for (let index = points.length - 1; index >= 0; index--) {
      const point = points[index];
      const px = x(dayMs(point.day));
      const py = y(point.low ?? point.value);
      lower += step ? `H${px}` : "";
      lower += step && index > 0 ? `V${y(points[index - 1].low ?? points[index - 1].value)}` : "";
      if (!step) lower += `L${px},${py}`;
    }
    band = `${upper}${lower}Z`;
  }

  const endX = step ? x(end) : x(dayMs(lastPoint.day));
  const endY = y(lastPoint.value);

  // Three date labels at most: start, middle, end.
  const dateTicks =
    x1 - x0 <= 2 * DAY_MS ? [first] : [x0, x0 + (x1 - x0) / 2, x1].map((ms) => Math.round(ms / DAY_MS) * DAY_MS);

  // The point in force at a given horizontal position.
  const indexAt = (clientX: number, rect: DOMRect) => {
    const ms = x0 + ((clientX - rect.left - PAD.left) / innerW) * (x1 - x0);
    if (step) {
      let found = 0;
      points.forEach((p, i) => {
        if (dayMs(p.day) <= ms + DAY_MS / 2) found = i;
      });
      return found;
    }
    let nearest = 0;
    points.forEach((p, i) => {
      if (Math.abs(dayMs(p.day) - ms) < Math.abs(dayMs(points[nearest].day) - ms)) nearest = i;
    });
    return nearest;
  };

  const shown = active === null ? null : points[active];
  const shownX = shown ? x(dayMs(shown.day)) : 0;

  return (
    <>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`${label}. Latest: ${format(lastPoint.value)} on ${dateLabel(dayMs(lastPoint.day), true)}.`}
        tabIndex={0}
        className="block touch-pan-y rounded-sm outline-offset-4"
        onPointerMove={(event) =>
          setActive(indexAt(event.clientX, event.currentTarget.getBoundingClientRect()))
        }
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const from = active ?? points.length - 1;
          const next = from + (event.key === "ArrowRight" ? 1 : -1);
          setActive(Math.min(points.length - 1, Math.max(0, next)));
        }}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={PAD.left} y={PAD.top - 6} width={innerW} height={innerH + 12} />
          </clipPath>
        </defs>

        {/* Gridlines and value axis */}
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-line"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted text-[11px]"
            >
              {tick.toLocaleString("en-US")}
            </text>
          </g>
        ))}

        {/* Date axis */}
        {dateTicks.map((ms, index) => (
          <text
            key={ms}
            x={x(ms)}
            y={HEIGHT - 8}
            textAnchor={dateTicks.length === 1 ? "middle" : index === 0 ? "start" : index === dateTicks.length - 1 ? "end" : "middle"}
            className="fill-muted text-[11px]"
          >
            {dateLabel(ms)}
          </text>
        ))}

        <g clipPath={`url(#${clipId})`}>
          {band && <path d={band} className="fill-chart" opacity={0.1} />}
          <path
            d={trace((p) => p.value)}
            fill="none"
            className="stroke-chart"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>

        {/* Crosshair */}
        {shown && (
          <g>
            <line
              x1={shownX}
              x2={shownX}
              y1={PAD.top}
              y2={PAD.top + innerH}
              className="stroke-line-strong"
              strokeWidth={1}
            />
            <circle cx={shownX} cy={y(shown.value)} r={5} className="fill-chart stroke-white" strokeWidth={2} />
          </g>
        )}

        {/* Latest value, labelled at the end of the line */}
        <circle cx={endX} cy={endY} r={5} className="fill-chart stroke-white" strokeWidth={2} />
        <text
          x={endX + 9}
          y={endY}
          dominantBaseline="middle"
          className="fill-ink text-[12px] font-medium"
        >
          {format(lastPoint.value)}
        </text>
      </svg>

      {shown && (
        <div
          className="pointer-events-none absolute top-2 z-10 w-max max-w-56 rounded-md border border-line bg-white px-3 py-2 text-xs shadow-[0_4px_16px_rgba(18,23,29,0.12)]"
          style={
            shownX > width / 2
              ? { right: width - shownX + 12 }
              : { left: shownX + 12 }
          }
        >
          <p className="text-muted">{dateLabel(dayMs(shown.day), true)}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-ink">
            <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded-full bg-chart" />
            {format(shown.value)}
          </p>
          {shown.low != null && shown.high != null && shown.low !== shown.high && (
            <p className="mt-0.5 text-body">
              {format(shown.low)} to {format(shown.high)}
            </p>
          )}
          {shown.note && <p className="mt-0.5 text-muted">{shown.note}</p>}
        </div>
      )}
    </>
  );
}

/** A tiny trend line for table rows. Decorative: the row carries the numbers. */
export function Sparkline({ values }: { values: number[] }) {
  const width = 96;
  const height = 28;
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const px = (index: number) =>
    values.length === 1 ? width - 5 : 4 + (index / (values.length - 1)) * (width - 9);
  const py = (value: number) =>
    max === min ? height / 2 : 4 + (1 - (value - min) / span) * (height - 8);
  const path = values.map((v, i) => `${i === 0 ? "M" : "L"}${px(i)},${py(v)}`).join("");
  const lastIndex = values.length - 1;
  return (
    <svg width={width} height={height} aria-hidden="true" className="block">
      {values.length > 1 && (
        <path
          d={path}
          fill="none"
          className="stroke-chart"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      <circle
        cx={px(lastIndex)}
        cy={py(values[lastIndex])}
        r={4}
        className="fill-chart stroke-white"
        strokeWidth={2}
      />
    </svg>
  );
}
