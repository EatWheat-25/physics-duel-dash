"""
Maths batch 02: Cambridge 9709 questions (P1, P3, M1, S1) made from code templates.

  python question-drafts/maths-batch-02/build.py              write questions.json and preview.html
  python question-drafts/maths-batch-02/build.py --sample     also print version 1 of every template
  python question-drafts/maths-batch-02/build.py --only=P3    only matching topics or titles; writes nothing

Each template picks its numbers, computes every answer, and checks it by a second method (numerical
integration, simulation, substitution back, brute-force counting). The build stops if the two disagree.
All versions of one template share an archetype tag, so a match never serves two in a row.
"""
import collections
import html
import importlib
import json
import random
import re
import sys
import traceback
from pathlib import Path

OUT = Path(__file__).resolve().parent
sys.path.insert(0, str(OUT))
import lib  # noqa: E402

for mod in ("p1", "p3", "m1", "s1"):
    if (OUT / f"{mod}.py").exists():
        importlib.import_module(mod)

only = next((a[7:] for a in sys.argv if a.startswith("--only=")), None)
questions, short, failed = [], [], []


def slug(s):
    return "_".join("".join(ch if ch.isalnum() else " " for ch in s.lower()).split())


# "1y" -> "y", "1 \\ln 4" -> "\\ln 4" (inside $...$ only; not after a digit, letter, decimal point, brace, ^ or _)
ONE = re.compile(r"(?<![\w.}^\\])1(?=[a-zA-Z](?![a-zA-Z])|\(| ?\\(?:ln|sin|cos|tan)\b)")


def tidy(text):
    return re.sub(r"\$[^$]*\$", lambda m: ONE.sub("", m.group()).replace("^{1}", "^1").replace("+  ", "+ "), text) if text else text


for tp in lib.TEMPLATES:
    if only and only not in tp["title"] and only not in tp["topic"]:
        continue
    comp, chapter = tp["topic"].split(": ", 1)
    tid = f"{comp.lower()}_{slug(tp['title'])}"
    made, seen = 0, set()
    lib.g.seed(tid)
    try:
        for _ in range(1500):
            if made == tp["versions"]:
                break
            try:
                stem, steps = tp["fn"]()
            except lib.Reject:
                continue
            if stem in seen:
                continue
            seen.add(stem)
            made += 1
            built = []
            for i, s in enumerate(steps):
                order = [0, 1, 2, 3]
                lib.g.shuffle(order)
                built.append({"id": f"mb2-{tid}-{made}-step-{i + 1}", "type": "mcq", "index": i, "marks": 1,
                              "title": s["title"], "prompt": tidy(s["prompt"]), "options": [tidy(s["options"][j]) for j in order],
                              "correctAnswer": order.index(0), "timeLimitSeconds": 20, "explanation": tidy(s["explanation"])})
            marks = len(built)
            secs = {"easy": 45, "medium": 60, "hard": 75}[tp["difficulty"]] * marks
            questions.append({
                "title": f"{comp}: {tp['title']} (#{made})", "subject": "math", "chapter": tp["topic"],
                "level": {"P1": "A1", "P3": "A2"}.get(comp, comp), "difficulty": tp["difficulty"], "rank_tier": None, "stem": tidy(stem),
                "total_marks": marks,
                "topic_tags": [comp.lower(), slug(chapter), "template", "maths_batch_02", f"archetype_mb2_{tid}"],
                "steps": built, "image_url": None, "main_question_timer_seconds": min(360, max(90, secs)), "graph": None,
                "structure_smiles": None, "is_enabled": True, "is_done": False})
    except Exception:
        failed.append(f"{tp['title']}: {traceback.format_exc(limit=-2)}")
    if made < tp["versions"]:
        short.append(f"{tp['title']}: {made}/{tp['versions']}")

if "--sample" in sys.argv:
    for item in questions:
        if not item["title"].endswith("(#1)"):
            continue
        print(f"## {item['title']} [{item['difficulty']}]\n{item['stem']}")
        for s in item["steps"]:
            print("  -", s["prompt"], "|", " ; ".join(("*" if j == s["correctAnswer"] else "") + o for j, o in enumerate(s["options"])), "\n     =>", s["explanation"])

print(f"{len(lib.TEMPLATES)} templates, {len(questions)} questions, {sum(len(v['steps']) for v in questions)} steps")
print(dict(collections.Counter(f"{v['level']} {v['difficulty']}" for v in questions)))
print("Fewer versions than asked:", short)
if len({v["title"] for v in questions}) != len(questions):
    failed.append("two templates share a title")
if failed:
    print("FAILED:\n" + "\n".join(failed))
    sys.exit(1)

if not only:
    # Campaign's topic list only sees the first 1,000 rows, so mix the chapters up before loading.
    shuffled = random.Random(2).sample(questions, len(questions))
    (OUT / "questions.json").write_text(json.dumps(shuffled, indent=1, ensure_ascii=False), encoding="utf-8")
    e = html.escape
    cards = []
    for item in questions:
        if not item["title"].endswith("(#1)"):
            continue
        st = ""
        for i, s in enumerate(item["steps"]):
            opts = "".join(f"<li{' class=ok' if j == s['correctAnswer'] else ''}>{e(o)}</li>" for j, o in enumerate(s["options"]))
            st += f"<div class=step><b>Step {i + 1}: {e(s['title'])}</b><div>{e(s['prompt'])}</div><ol type=A>{opts}</ol><div class=ex>{e(s['explanation'])}</div></div>"
        cards.append(f"<div class=q><h3>{e(item['title'])}</h3><p class=meta>{e(item['chapter'])} · {item['level']} · {item['difficulty']} · {item['total_marks']} marks</p><div class=main>{e(item['stem'])}</div>{st}</div>")
    head = """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Maths batch 02</title>
<link rel=stylesheet href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css"><script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js" onload="renderMathInElement(document.body,{delimiters:[{left:'$',right:'$',display:false}]})"></script>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:820px;margin:0 auto;padding:16px;background:#f4f4f5;color:#111}.q{background:#fff;border-radius:10px;padding:16px 20px;margin:18px 0}.meta{color:#666;font-size:13px}.main{border-left:4px solid #3b82f6;padding-left:12px}.step{border-top:1px solid #eee;margin-top:10px;padding-top:8px}ol{margin:4px 0}li.ok{font-weight:600;color:#0a6b2d}.ex{color:#444;font-size:14px;background:#f6f6f6;padding:6px 8px;border-radius:6px}</style></head><body><h1>Maths batch 02</h1>"""
    (OUT / "preview.html").write_text(
        head + f"<p class=meta>Version 1 of each of {len(cards)} templates ({len(questions)} questions in total). Correct option in green.</p>"
        + "".join(cards) + "</body></html>", encoding="utf-8")
