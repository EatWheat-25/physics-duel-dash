/**
 * Template -> game question exporter
 *
 * Turns the checked templates in papers/_templates/templates.json into a draft batch in the
 * same format as the hand-written batches, so scripts/insert-question-batch.ts can load it
 * into questions_v2. No AI is used: the template engine picks the numbers and computes every
 * answer and wrong option by formula.
 *
 * Only templates that passed every check are used (healthy, solved blind with no
 * disagreements). A template that needs a figure is only used if its figure check passed,
 * and every version's figure is drawn from that version's own numbers. A version whose
 * figure fails to draw is replaced by another version.
 *
 * Usage:
 *   npx tsx scripts/export-templates.ts [flags]
 *
 * Flags:
 *   --versions=<n>   Versions per template (default 5)
 *   --level=<A1|A2>  Only this level (default both)
 *   --out=<folder>   Output batch folder (default question-drafts/templates-batch-01)
 *   --seed=<n>       Base seed (default 1); the same seed gives the same batch
 *   --from=<id>      Only templates whose id sorts at or after this (e.g. tpl_9702_20261213)
 *
 * Output:
 *   <out>/questions.json                         the batch, ready for insert-question-batch.ts
 *   <out>/preview.html                           checking page (correct option in green)
 *   public/question-diagrams/tpl/<id>-v<n>.svg   figures, served by the site
 *
 * All versions of one template share one archetype tag (archetype_tpl_<id>), so the game's
 * anti-clumping never serves two versions of the same template back to back.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { instantiate, seededRandom, type QuestionInstance, type QuestionTemplate } from './lib/template-engine';

const run = promisify(execFile);

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const VERSIONS = Number(arg('versions') ?? 5);
const LEVEL = arg('level');
const OUT = arg('out') ?? 'question-drafts/templates-batch-01';
const BASE_SEED = Number(arg('seed') ?? 1);
const FROM = arg('from'); // only templates whose id sorts at or after this, e.g. tpl_9702_20261213
const FIG_PUBLIC_DIR = 'public/question-diagrams/tpl';
const WORK_DIR = 'papers/_export';

// Cambridge 9702 syllabus topic numbers, used for the "Chapter N: Topic" label the game shows.
const CHAPTERS = [
  'Physical quantities and units', 'Kinematics', 'Dynamics', 'Forces, density and pressure',
  'Work, energy and power', 'Deformation of solids', 'Waves', 'Superposition', 'Electricity',
  'D.C. circuits', 'Particle physics', 'Motion in a circle', 'Gravitational fields', 'Temperature',
  'Ideal gases', 'Thermodynamics', 'Oscillations', 'Electric fields', 'Capacitance',
  'Magnetic fields', 'Alternating currents', 'Quantum physics', 'Nuclear physics',
  'Medical physics', 'Astronomy and cosmology',
];

interface SavedTemplate {
  id: string;
  template: QuestionTemplate;
  subject: string;
  topics: string[];
  topic_key: string;
  level: 'A1' | 'A2';
  usable: boolean;
  figure?: { attempted: boolean; ok: boolean };
}

function chapterFor(topic: string): string {
  const i = CHAPTERS.findIndex((c) => c.toLowerCase() === topic.toLowerCase());
  return i >= 0 ? `Chapter ${i + 1}: ${CHAPTERS[i]}` : topic;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function hashSeed(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

async function drawFigure(t: QuestionTemplate, inst: QuestionInstance, dir: string): Promise<string | null> {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'script.py'), `PARAMS = ${JSON.stringify(inst.values)}\n\n${t.figure_script}\n`);
  try {
    const { stdout } = await run('python', [resolve('scripts/figures_pilot.py'), 'render-one', dir]);
    const res = JSON.parse(stdout.trim().split('\n').pop() ?? '{}');
    return res.ok ? join(dir, 'figure.svg') : null;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function previewHtml(title: string, questions: any[]): string {
  const cards = questions.map((q, n) => {
    const steps = q.steps.map((s: any, i: number) => `<div class=step><b>Step ${i + 1}: ${esc(s.title)}</b><div>${esc(s.prompt)}</div><ol type=A>${s.options
      .map((o: string, k: number) => `<li${k === s.correctAnswer ? ' class=ok' : ''}>${esc(o)}</li>`)
      .join('')}</ol><div class=ex>${esc(s.explanation)}</div></div>`).join('');
    return `<div class=q><h3>${n + 1}. ${esc(q.title)}</h3><p class=meta>${esc(q.chapter)} · ${q.level} · ${q.difficulty} · ${q.total_marks} marks</p><div class=main>${esc(q.stem).replace(/\n/g, '<br>')}</div>${q.image_url ? `<img src="../../public${q.image_url}">` : ''}<div class=phase>Steps</div>${steps}</div>`;
  });
  return `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<link rel=stylesheet href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js" onload="renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},{left:'\\\\(',right:'\\\\)',display:false}]})"></script>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:820px;margin:0 auto;padding:16px;background:#f4f4f5;color:#111}.q{background:#fff;border-radius:10px;padding:16px 20px;margin:18px 0;box-shadow:0 1px 3px #0002}.meta{color:#666;font-size:13px}img{max-width:100%;border:1px solid #ddd;margin:8px 0}.phase{font-size:12px;font-weight:700;letter-spacing:.05em;color:#555;text-transform:uppercase;margin-top:14px}.main{border-left:4px solid #3b82f6;padding-left:12px}.step{border-top:1px solid #eee;margin-top:10px;padding-top:8px}ol{margin:4px 0}li.ok{font-weight:600;color:#0a6b2d}.ex{color:#444;font-size:14px;background:#f6f6f6;padding:6px 8px;border-radius:6px}</style></head><body><h1>${esc(title)}</h1>
<p class=meta>${questions.length} questions made from checked templates. Same scenario per template, different numbers; every answer computed by formula. Correct option in green.</p>${cards.join('\n')}</body></html>`;
}

async function main() {
  const all: SavedTemplate[] = JSON.parse(await readFile('papers/_templates/templates.json', 'utf8'));
  const chosen = all.filter((s) =>
    s.usable &&
    (!LEVEL || s.level === LEVEL) &&
    (!FROM || s.id >= FROM) &&
    (!s.template.needs_figure || (s.figure?.ok && s.template.figure_script.trim())),
  );
  const skipped = all.filter((s) => (!LEVEL || s.level === LEVEL) && (!FROM || s.id >= FROM) && !chosen.includes(s));
  console.log(`${chosen.length} templates to export (${skipped.length} skipped: failed checks or figure), ${VERSIONS} versions each`);

  await mkdir(OUT, { recursive: true });
  await mkdir(FIG_PUBLIC_DIR, { recursive: true });

  const questions: any[] = [];
  const problems: string[] = [];

  for (const s of chosen) {
    const t = s.template;
    const rand = seededRandom(hashSeed(s.id) + BASE_SEED);
    const seenStems = new Set<string>();
    let made = 0;
    let tries = 0;
    while (made < VERSIONS && tries < VERSIONS * 6) {
      tries++;
      let inst: QuestionInstance;
      try {
        inst = instantiate(t, rand);
      } catch (err) {
        problems.push(`${s.id}: ${(err as Error).message}`);
        break;
      }
      if (seenStems.has(inst.stem)) continue; // same numbers as an earlier version
      const n = made + 1;

      let imageUrl: string | null = null;
      if (t.needs_figure) {
        const svg = await drawFigure(t, inst, join(WORK_DIR, s.id, `v${n}`));
        if (!svg) continue; // this version's figure failed to draw; try other numbers
        const name = `${s.id}-v${n}.svg`;
        await copyFile(svg, join(FIG_PUBLIC_DIR, name));
        imageUrl = `/question-diagrams/tpl/${name}`;
      }

      seenStems.add(inst.stem);
      made++;
      const topic = s.topics[0] ?? s.topic_key;
      const stepTopics = t.steps.flatMap((st) => st.topics ?? []).map(slug);
      questions.push({
        title: `${topic}: ${t.title} (#${n})`,
        subject: 'physics',
        chapter: chapterFor(topic),
        level: s.level,
        difficulty: t.difficulty,
        rank_tier: null,
        stem: inst.stem,
        total_marks: inst.total_marks,
        topic_tags: [...new Set([...s.topics.map(slug), ...stepTopics, 'template', `archetype_tpl_${s.id}`])],
        steps: inst.steps.map((st, i) => ({ id: `${s.id}-v${n}-step-${i + 1}`, ...st })),
        image_url: imageUrl,
        main_question_timer_seconds: inst.main_question_timer_seconds,
        graph: null,
        structure_smiles: null,
        is_enabled: true,
        is_done: false,
      });
    }
    if (made < VERSIONS) problems.push(`${s.id} (${t.title}): only ${made} of ${VERSIONS} versions`);
    process.stdout.write(`  ${s.level} ${s.id}  ${made}/${VERSIONS}  ${t.title}\n`);
  }

  await writeFile(join(OUT, 'questions.json'), JSON.stringify(questions, null, 1));
  await writeFile(join(OUT, 'preview.html'), previewHtml(`Template batch (${questions.length} questions)`, questions));

  const byLevel: Record<string, number> = {};
  for (const q of questions) byLevel[q.level] = (byLevel[q.level] ?? 0) + 1;
  console.log(`\nWrote ${questions.length} questions to ${OUT} ${JSON.stringify(byLevel)}`);
  if (problems.length) console.log(`\nNotes:\n  ${problems.join('\n  ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
