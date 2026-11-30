"use client";

// Thin wrappers around PriceChart. They exist because a server page cannot
// hand a formatting function to a client component, so each chart owns its own.

import { PriceChart, type ChartPoint } from "./price-chart";

const rupees = (value: number) =>
  `Rs ${value.toLocaleString("en-US", { maximumFractionDigits: value < 100 ? 2 : 0 })}`;

const symbols: Record<string, string> = { USD: "$", PKR: "Rs ", CNY: "¥", EUR: "€" };

export function ListingPriceChart({
  points,
  until,
  name,
}: {
  points: ChartPoint[];
  until: string;
  name: string;
}) {
  return (
    <PriceChart
      points={points}
      step
      until={until}
      format={rupees}
      label={`Average listed price of ${name} on Tradene, in rupees per kilogram`}
    />
  );
}

export function ReferencePriceChart({
  points,
  currency,
  name,
}: {
  points: ChartPoint[];
  currency: string;
  name: string;
}) {
  const symbol = symbols[currency] ?? `${currency} `;
  return (
    <PriceChart
      points={points}
      step={false}
      format={(value) =>
        `${symbol}${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
      }
      label={`International reference price of ${name}`}
    />
  );
}
