import Link from "next/link";
import {
  formatReference,
  formatRupees,
  shortDate,
  type MarketRow,
} from "@/lib/market";
import { Sparkline } from "./price-chart";

/** Signed 30-day change. Neutral ink: a rising price is not good or bad in itself. */
export function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">—</span>;
  if (Math.abs(value) < 0.05) return <span className="text-body">No change</span>;
  const up = value > 0;
  return (
    <span className="whitespace-nowrap text-ink">
      <span aria-hidden="true" className="mr-1 text-[10px]">
        {up ? "▲" : "▼"}
      </span>
      <span className="sr-only">{up ? "Up" : "Down"} </span>
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

const th =
  "whitespace-nowrap border-b border-line bg-surface px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-muted";
const td = "whitespace-nowrap border-b border-line px-4 py-3";

export function MarketTable({
  rows,
  compact = false,
}: {
  rows: MarketRow[];
  /** The short version for the home page: fewer columns. */
  compact?: boolean;
}) {
  const wide = compact ? "hidden" : "hidden md:table-cell";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th className={th}>Chemical</th>
            <th className={`${th} text-right`}>Average (Rs / kg)</th>
            <th className={`${th} ${wide} text-right`}>Low</th>
            <th className={`${th} ${wide} text-right`}>High</th>
            <th className={`${th} hidden text-right sm:table-cell`}>Suppliers</th>
            <th className={`${th} text-right`}>30 days</th>
            <th className={`${th} hidden lg:table-cell`}>Trend</th>
            <th className={`${th} ${compact ? "hidden" : "hidden lg:table-cell"}`}>
              International reference
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const series = row.points
              .map((p) => p.average)
              .filter((v): v is number => v !== null);
            return (
              <tr key={row.cas} className="hover:bg-surface">
                <td className={`${td} min-w-44 whitespace-normal`}>
                  <Link
                    href={`/market/${row.cas}`}
                    className="font-medium text-ink hover:text-brand"
                  >
                    {row.name}
                  </Link>
                  <p className="font-mono text-xs text-muted">CAS {row.cas}</p>
                </td>
                <td className={`${td} text-right font-semibold text-ink`}>
                  {row.current?.average != null ? formatRupees(row.current.average) : "—"}
                </td>
                <td className={`${td} ${wide} text-right text-body`}>
                  {row.current?.low != null ? formatRupees(row.current.low) : "—"}
                </td>
                <td className={`${td} ${wide} text-right text-body`}>
                  {row.current?.high != null ? formatRupees(row.current.high) : "—"}
                </td>
                <td className={`${td} hidden text-right text-body sm:table-cell`}>
                  {row.current?.suppliers ?? 0}
                </td>
                <td className={`${td} text-right`}>
                  <Change value={row.change30} />
                </td>
                <td className={`${td} hidden lg:table-cell`}>
                  <Sparkline values={series} />
                </td>
                <td className={`${td} ${compact ? "hidden" : "hidden lg:table-cell"}`}>
                  {row.latestReference ? (
                    <>
                      <span className="text-ink">{formatReference(row.latestReference)}</span>
                      <span className="block text-xs text-muted">
                        {row.latestReference.market} · {shortDate(row.latestReference.observedOn)}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
