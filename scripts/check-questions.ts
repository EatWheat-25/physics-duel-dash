/**
 * Check questions with the game's own renderer. Read-only: never writes to the database.
 *
 *   npx tsx scripts/check-questions.ts question-drafts/maths-batch-02/questions.json
 *   npx tsx scripts/check-questions.ts --db                 every enabled question in questions_v2
 *   npx tsx scripts/check-questions.ts --db --subject=math  one subject only
 *   ... --json=<file>   also write every problem to a JSON file
 *
 * Errors (exit code 1): wrong option count, bad correctAnswer, two options that look the same or have
 * the same value, LaTeX that fails to render, raw LaTeX or $ left in plain text, missing image files.
 * Warnings: no explanation, the answer's number never appears in the explanation, repeated stems.
 */
import { createClient } from '@supabase/supabase-js';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];

async function loadRenderer(): Promise<(text: string) => string> {
  // Bundle the real MathText component so the check sees exactly what players see.
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'qcheck-')), 'render.cjs');
  await build({
    stdin: {
      contents: `import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
        import { MathText } from '@/components/math/MathText'; import { normalizeInlineMathOption } from '@/lib/optionMath';
        export const render = (t) => renderToStaticMarkup(createElement(MathText, { text: t }));
        export const option = (t) => render(normalizeInlineMathOption(t));`,
      resolveDir: process.cwd(), loader: 'tsx',
    },
    bundle: true, platform: 'node', format: 'cjs', outfile: out, jsx: 'automatic', logLevel: 'error',
    alias: { '@': path.resolve('src') }, loader: { '.css': 'empty', '.woff': 'empty', '.woff2': 'empty', '.ttf': 'empty' },
  });
  const mod = await import(pathToFileURL(out).href);
  const m = mod.default ?? mod;
  const cache = new Map<string, string>();
  return (t) => {
    const hit = cache.get(t);
    if (hit !== undefined) return hit;
    const html = t.startsWith('\u0001') ? m.option(t.slice(1)) : m.render(t);
    cache.set(t, html);
    return html;
  };
}

async function loadFromDb(): Promise<any[]> {
  const env: Record<string, string> = {};
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const i = line.indexOf('=');
    if (i > 0 && !line.trim().startsWith('#')) env[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  const sb = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const all: any[] = [];
  for (let o = 0; ; o += 500) {
    let q = sb.from('questions_v2').select('*').eq('is_enabled', true).order('id').range(o, o + 499);
    if (flag('subject')) q = q.eq('subject', flag('subject')!);
    const { data, error } = await q;
    if (error) throw error;
    all.push(...data);
    if (data.length < 500) return all;
  }
}

/** Value of a plain numeric option such as "$2.50\,\text{m}$", with its unit; null if it isn't one number. */
function numeric(o: string): string | null {
  const s = o.replace(/\$|\\[,;! ]|\\left|\\right/g, '').replace(/\s+/g, '').replace(/\u2212/g, '-');
  let m = s.match(/^(-?\d+(?:\.\d+)?)(?:\\times10\^\{?(-?\d+)\}?)?(.*)$/);
  if (m && !/[\d^+\-]/.test(m[3].replace(/\^\{?-?\d\}?/g, ''))) return `${(Number(m[1]) * 10 ** Number(m[2] ?? 0)).toPrecision(9)}|${m[3]}`;
  m = s.match(/^(-?)\\[dt]?frac\{(-?\d+)\}\{(\d+)\}$/);
  return m ? `${((m[1] ? -1 : 1) * Number(m[2]) / Number(m[3])).toPrecision(9)}|` : null;
}

const visible = (html: string) => html.replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<msqrt>|class="mord sqrt"/g, (m) => (m[0] === '<' ? '√' : `${m}>√<i`)).replace(/<[^>]+>/g, '');
const plainOnly = (t: string) => t.replace(/\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, ' ');

async function main() {
  const file = args.find((a) => !a.startsWith('--'));
  const questions: any[] = args.includes('--db') ? await loadFromDb() : JSON.parse(fs.readFileSync(file!, 'utf8'));
  const render = await loadRenderer();
  const problems: { level: 'error' | 'warn'; kind: string; title: string; id?: string; detail: string }[] = [];
  const stems = new Map<string, string>();
  const titles = new Set<string>();
  const positions = [0, 0, 0, 0];
  let steps = 0;

  for (const q of questions) {
    const add = (level: 'error' | 'warn', kind: string, detail = '') => problems.push({ level, kind, title: q.title, id: q.id, detail });
    const text = (where: string, t: unknown, isOption = false) => {
      if (typeof t !== 'string' || !t.trim()) return add('error', 'empty text', where);
      const html = render((isOption ? '\u0001' : '') + t);
      if (html.includes('katex-error')) add('error', 'LaTeX does not render', `${where}: ${t}`);
      if (/\\[a-zA-Z]+|\$/.test(plainOnly(t).replace(/\\n/g, ' ')) && !(isOption && /katex/.test(html))) add('error', 'raw LaTeX in plain text', `${where}: ${t}`);
      if (/NaN|undefined|Infinity|\{\{/.test(t)) add('error', 'broken value in text', `${where}: ${t}`);
    };

    if (titles.has(q.title)) add('warn', 'repeated title');
    titles.add(q.title);
    const stemKey = `${q.stem}|${q.image_url ?? ''}`;
    if (stems.has(stemKey)) add('warn', 'repeated stem', `same as ${stems.get(stemKey)}`);
    stems.set(stemKey, q.title);
    if (!['easy', 'medium', 'hard'].includes(q.difficulty)) add('error', 'bad difficulty', q.difficulty);
    if (!['A1', 'A2', 'M1', 'S1'].includes(q.level)) add('error', 'bad level', q.level);
    if ((q.topic_tags ?? []).filter((t: string) => t.startsWith('archetype_')).length !== 1) add('warn', 'needs exactly one archetype tag');
    text('stem', q.stem);
    if (q.image_url?.startsWith('/') && !fs.existsSync(path.join('public', q.image_url))) add('error', 'missing image file', q.image_url);

    const list = Array.isArray(q.steps) ? q.steps : [];
    if (!list.length) add('error', 'no steps');
    list.forEach((s: any, i: number) => {
      steps++;
      const at = `step ${i + 1}`;
      const opts: string[] = s.options ?? [];
      const n = s.type === 'true_false' ? 2 : 4;
      if (opts.length !== n) return add('error', 'wrong option count', `${at}: ${opts.length}`);
      if (!Number.isInteger(s.correctAnswer) || s.correctAnswer < 0 || s.correctAnswer >= n) return add('error', 'bad correctAnswer', `${at}: ${s.correctAnswer}`);
      if (n === 4) positions[s.correctAnswer]++;
      text(`${at} prompt`, s.prompt ?? s.question);
      opts.forEach((o, k) => text(`${at} option ${k + 1}`, o, true));
      const looks = opts.map((o) => visible(render('\u0001' + o)).replace(/\s+/g, ''));
      if (new Set(looks).size !== n) add('error', 'two options look the same', `${at}: ${opts.join(' | ')}`);
      const values = opts.map(numeric);
      const correct = values[s.correctAnswer];
      values.forEach((v, k) => {
        if (v !== null && v === correct && k !== s.correctAnswer) add('error', 'wrong option equals the answer', `${at}: ${opts.join(' | ')}`);
      });
      if (!s.explanation) add('warn', 'no explanation', at);
      else {
        text(`${at} explanation`, s.explanation);
        const num = opts[s.correctAnswer].match(/\d+(?:\.\d+)?/)?.[0];
        if (correct && num && !s.explanation.includes(num)) add('warn', 'answer not in explanation', `${at}: ${opts[s.correctAnswer]} // ${s.explanation}`);
      }
    });
  }

  const tally: Record<string, number> = {};
  for (const p of problems) tally[`${p.level}: ${p.kind}`] = (tally[`${p.level}: ${p.kind}`] ?? 0) + 1;
  console.log(`Checked ${questions.length} questions, ${steps} steps. Answer positions A-D: ${positions.join(', ')}`);
  console.log(Object.keys(tally).length ? tally : 'No problems found.');
  for (const p of problems.filter((x) => x.level === 'error').slice(0, 40)) console.log(`  ${p.kind} | ${p.title} | ${p.detail.slice(0, 300)}`);
  if (flag('json')) fs.writeFileSync(flag('json')!, JSON.stringify(problems, null, 1));
  if (problems.some((p) => p.level === 'error')) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
