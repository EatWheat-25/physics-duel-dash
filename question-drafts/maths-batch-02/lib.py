"""
Helpers for maths-batch-02. A template is a function decorated with @q(...): it picks numbers with r/c/nz,
returns (stem, steps), and proves its own answer with ok(...) by a second method.

  T(r"...<name>...", extra=...)   fills <name> from the caller's local variables (or extras), as LaTeX
  S(title, prompt, correct, wrongs, why)   one 1-mark step; give 3+ wrongs, clashing ones are dropped
  need(cond)   reject these numbers and try others (ugly numbers, clashing options)
  ok(cond)     the answer must agree with the second method; a failure stops the build
"""
import math
import random
import re
import sys

import mpmath
import sympy as sp

x, y, t, k, n, u = sp.symbols("x y t k n u", real=True)
Q = sp.Rational
pi, sqrt, E, ln, sin, cos, tan = sp.pi, sp.sqrt, sp.E, sp.log, sp.sin, sp.cos, sp.tan
TEMPLATES = []
g = random.Random()


class Reject(Exception):
    pass


def need(cond):
    if not cond:
        raise Reject


def ok(cond):
    assert bool(cond), "second method disagrees"


def near(p, q, tol=1e-6):
    p, q = float(sp.N(p)), float(sp.N(q))
    return abs(p - q) <= tol * max(1, abs(p), abs(q))


def same(p, q):
    """Equal as functions, compared at several points."""
    p, q = sp.sympify(p), sp.sympify(q)
    syms = sorted(p.free_symbols | q.free_symbols, key=str)
    for s in (0.37, 1.31, 2.83):
        at = {v: s + 0.17 * i for i, v in enumerate(syms)}
        v, w = complex(sp.N(p.subs(at))), complex(sp.N(q.subs(at)))
        if abs(v - w) > 1e-8 * max(1, abs(v)):
            return False
    return True


def slope(f, at):
    h = 1e-6
    return (float(sp.N(f.subs(x, at + h))) - float(sp.N(f.subs(x, at - h)))) / (2 * h)


def area(f, lo, hi, v=x):
    return mpmath.quad(sp.lambdify(v, f, "mpmath"), [float(lo), float(hi)])


def r(lo, hi):
    return g.randint(lo, hi)


def c(*v):
    return g.choice(v)


def nz(lo, hi):
    v = 0
    while v == 0:
        v = g.randint(lo, hi)
    return v


def sf(v, d=3):
    """d significant figures, or the exact value when it is shorter than that."""
    v = float(v)
    if abs(v) < 1e-12:
        return "0"
    p = d - 1 - math.floor(math.log10(abs(v)) + 1e-12)
    rv = math.copysign(math.floor(abs(v) * 10.0**p + 0.5 + 1e-9) / 10.0**p, v)
    out = f"{rv:.{max(p, 0)}f}"
    if abs(rv - v) < 1e-9 * max(1, abs(v)) and "." in out:
        out = out.rstrip("0").rstrip(".")
    elif abs(rv - v) >= 1e-9 and "." in out and len(re.sub(r"^-?0*\.?0*", "", out).replace(".", "")) > d:
        out = out[:-1].rstrip(".")  # rounded up to the next power of ten, e.g. 9.996 -> 10.0
    return out


def tex(v):
    if isinstance(v, str):
        return v
    if isinstance(v, float):
        return sf(v)
    return sp.latex(sp.sympify(v), ln_notation=True, inv_trig_style="power")


def T(s, **extra):
    env = {**sys._getframe(1).f_locals, **extra}
    return re.sub(r"<([A-Za-z_]\w*)>", lambda m: tex(env[m[1]]), s)


def U(v, unit=""):
    """A number to 3 s.f. with its unit."""
    return f"${sf(v)}" + (UNITS.get(unit, rf"\,\text{{{unit}}}") if unit else "") + "$"


UNITS = {"m/s": r"\,\text{m s}^{-1}", "m/s2": r"\,\text{m s}^{-2}", "cm2": r"\,\text{cm}^2", "deg": r"^\circ"}


def pair(p, s, join="and"):
    return f"${tex(p)}$ {join} ${tex(s)}$"


def pt(p, s):
    return f"$({tex(p)}, {tex(s)})$"


def yeq(e):
    return f"$y = {tex(sp.expand(e))}$"


def sg(v, sym=""):
    """Signed term for the middle of an expression: sg(-3, 'x') -> '- 3x'."""
    m = "" if sym and abs(v) == 1 else tex(abs(v))
    return f"{'+' if v > 0 else '-'} {m}{sym}"


def S(title, prompt, correct, wrongs, why):
    show = lambda v: v if isinstance(v, str) else f"${tex(v)}$"
    key = lambda v: " and ".join(sorted(show(v).split(" and "))) if "(" not in show(v) else show(v)  # "2 and 3" = "3 and 2"
    picked, texts, keys = [], [show(correct)], [key(correct)]
    for w in wrongs:
        if w == "" or w is None or key(w) in keys:
            continue
        if not isinstance(w, str):
            if sp.sympify(w).has(sp.zoo, sp.nan, sp.oo):
                continue
            if any(not isinstance(p, str) and same(p, w) for p in [correct] + picked):
                continue
        picked.append(w)
        texts.append(show(w))
        keys.append(key(w))
        if len(picked) == 3:
            return {"title": title, "prompt": prompt, "options": texts, "explanation": why}
    raise Reject


def q(topic, title, difficulty, versions=24):
    def deco(fn):
        TEMPLATES.append(dict(topic=topic, title=title, difficulty=difficulty, versions=versions, fn=fn))
        return fn
    return deco


def roots_deg(f, lo=0, hi=360):
    """All sign changes of f (degrees) in [lo, hi], by scanning and bisection: independent of the algebra."""
    out, step, i = [], 0.25, 0
    while lo + i * step < hi:
        l, h = lo + i * step - 1e-7, lo + (i + 1) * step - 1e-7
        i += 1
        if f(l) * f(h) < 0 and abs(f(l) - f(h)) < 5:
            for _ in range(60):
                m = (l + h) / 2
                l, h = (m, h) if f(l) * f(m) > 0 else (l, m)
            out.append(l)
    return out


def D1(v):
    """Angle in degrees to 1 decimal place."""
    return f"{math.floor(v * 10 + 0.5 + 1e-9) / 10:.1f}"


def degs(p, s):
    return rf"${D1(p)}^\circ$ and ${D1(s)}^\circ$"


dsin = lambda v: math.sin(math.radians(v))
dcos = lambda v: math.cos(math.radians(v))
dtan = lambda v: math.tan(math.radians(v))
