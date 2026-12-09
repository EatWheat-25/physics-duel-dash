// Test mode for new questions: keep only the newest questions enabled for online matches,
// disable everything else, and save a backup so the old state can be restored.
//
// The game server only picks questions with is_enabled = true (supabase/functions/game-ws),
// so this changes what players get without any code change.
//
//   npx tsx scripts/enable-latest-questions.ts --latest 10            # dry run: show what would change
//   npx tsx scripts/enable-latest-questions.ts --since 2026-11-22     # dry run, keep rows created on/after a date
//   npx tsx scripts/enable-latest-questions.ts --latest 10 --apply    # actually write (saves a backup first)
//   npx tsx scripts/enable-latest-questions.ts --restore scripts/question-backups/<file>.json --apply
//
// Backups go to scripts/question-backups/ and record every row's is_enabled value before the change.
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const apply = args.includes('--apply');
const latest = flag('--latest');
const since = flag('--since');
const restore = flag('--restore');

if ([latest, since, restore].filter(Boolean).length !== 1) {
  console.error('Pass exactly one of: --latest <N> | --since <YYYY-MM-DD> | --restore <backup.json>   (add --apply to write)');
  process.exit(1);
}

const env: Record<string, string> = {};
for (const line of fs.readFileSync(path.resolve('.env'), 'utf8').split(/\r?\n/)) {
  const t = line.trim();
  const i = t.indexOf('=');
  if (!t || t.startsWith('#') || i <= 0) continue;
  env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
}
const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

type Row = { id: string; title: string; subject: string; is_enabled: boolean; created_at: string | null };

// Supabase caps a select at 1000 rows, so page through the whole table.
async function fetchAll(): Promise<Row[]> {
  const out: Row[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('questions_v2')
      .select('id,title,subject,is_enabled,created_at')
      .order('created_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

async function setEnabled(ids: string[], value: boolean) {
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { error } = await supabase.from('questions_v2').update({ is_enabled: value }).in('id', chunk);
    if (error) throw error;
  }
}

const rows = await fetchAll();
console.log(`questions_v2: ${rows.length} rows, ${rows.filter((r) => r.is_enabled).length} currently enabled`);

// Desired is_enabled per id.
const desired = new Map<string, boolean>();
if (restore) {
  const backup: Record<string, boolean> = JSON.parse(fs.readFileSync(restore, 'utf8')).is_enabled;
  for (const r of rows) if (r.id in backup) desired.set(r.id, backup[r.id]);
} else {
  const keep = new Set(
    latest
      ? rows.slice(0, Number(latest)).map((r) => r.id)
      : rows.filter((r) => r.created_at && r.created_at >= since!).map((r) => r.id),
  );
  if (keep.size === 0) {
    console.error('That selection matches no questions; refusing to disable everything.');
    process.exit(1);
  }
  for (const r of rows) desired.set(r.id, keep.has(r.id));
  console.log(`\nWill keep ${keep.size} enabled:`);
  for (const r of rows.filter((r) => keep.has(r.id))) {
    console.log(`  ${r.created_at?.slice(0, 16)}  ${r.subject.padEnd(9)} ${r.title}`);
  }
}

const toEnable = rows.filter((r) => desired.get(r.id) === true && !r.is_enabled).map((r) => r.id);
const toDisable = rows.filter((r) => desired.get(r.id) === false && r.is_enabled).map((r) => r.id);
console.log(`\nChanges: enable ${toEnable.length}, disable ${toDisable.length}`);

if (!apply) {
  console.log('\nDry run — nothing written. Re-run with --apply to make these changes.');
  process.exit(0);
}

if (!restore) {
  const dir = path.resolve('scripts/question-backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `is-enabled-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  const snapshot = Object.fromEntries(rows.map((r) => [r.id, r.is_enabled]));
  fs.writeFileSync(file, JSON.stringify({ takenAt: new Date().toISOString(), is_enabled: snapshot }, null, 2));
  console.log(`Backup saved: ${path.relative(process.cwd(), file)}`);
}

await setEnabled(toEnable, true);
await setEnabled(toDisable, false);
console.log('Done.');
