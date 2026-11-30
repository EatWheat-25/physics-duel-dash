"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { Panel, TableState, must, tableClass, tdClass, thClass, useLoad } from "./shared";

type Entry = {
  id: number;
  action: string;
  created_at: string;
  user_id: string;
  email: string;
  listing: { title: string; company: { name: string } | null } | null;
};

const actionLabels: Record<string, string> = {
  view: "Viewed listing",
  message: "Sent an enquiry",
  sample_request: "Requested a sample",
};

async function loadEntries(db: SupabaseClient) {
  const rows = must(
    await db
      .from("restricted_access_log")
      .select("id, action, created_at, user_id, listing:listings(title, company:companies(name))")
      .order("created_at", { ascending: false })
      .limit(300),
  ) as unknown as Omit<Entry, "email">[];

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const emails = new Map<string, string>();
  if (userIds.length > 0) {
    const profiles = must(
      await db.from("profiles").select("id, email").in("id", userIds),
    ) as { id: string; email: string | null }[];
    for (const p of profiles) emails.set(p.id, p.email ?? "");
  }
  return rows.map((row) => ({ ...row, email: emails.get(row.user_id) ?? "" }));
}

export function AuditLog() {
  const { data, error } = useLoad(loadEntries);

  return (
    <Panel
      title="Restricted chemical audit log"
      description="Every enquiry and sample request made about a restricted chemical, newest first."
    >
      <TableState
        loading={data === null && !error}
        error={error}
        empty={data?.length === 0 && "No activity on restricted chemicals yet."}
      />
      {data && data.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>When</th>
                <th className={thClass}>Account</th>
                <th className={thClass}>Action</th>
                <th className={thClass}>Listing</th>
                <th className={thClass}>Seller</th>
              </tr>
            </thead>
            <tbody>
              {data.map((entry) => (
                <tr key={entry.id}>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {new Date(entry.created_at).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className={tdClass}>{entry.email || entry.user_id}</td>
                  <td className={tdClass}>{actionLabels[entry.action] ?? entry.action}</td>
                  <td className={tdClass}>{entry.listing?.title ?? "Deleted listing"}</td>
                  <td className={tdClass}>{entry.listing?.company?.name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
