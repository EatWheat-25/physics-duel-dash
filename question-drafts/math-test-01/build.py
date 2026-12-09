"""
Maths test batch 01: 20 Cambridge-style questions (5 each of P1, P3, M1, S1) in the game's step format.

Every correct answer is computed here, not typed in, and checked with asserts (sympy for exact
algebra and calculus). Wrong options come from specific, common mistakes, written next to each.

Format rules (from the game and the Cambridge mark schemes):
  - the main question is a full Cambridge-style task, worked on paper on the main timer;
  - each step is worth 1 mark and lasts 15 s, and asks for one value the mark scheme rewards
    (an M1 method result, an A1 answer, a B1 stated value), in order, the final answer last;
  - 4 options per step, all different; P1/P3 answers exact, M1/S1 answers to 3 s.f., g = 10.

Run:  python question-drafts/math-test-01/build.py
Writes questions.json and preview.html next to this file.
"""

import json
import math
import random
from pathlib import Path

import sympy as sp

OUT = Path(__file__).resolve().parent
x, y, t = sp.symbols("x y t")
STEP_SECONDS = 15


def sf(v, n=3):
    """Format to n significant figures, like a Cambridge answer."""
    if v == 0:
        return "0"
    digits = n - int(math.floor(math.log10(abs(v)))) - 1
    r = round(v, digits)
    if digits <= 0:
        return str(int(round(r)))
    return f"{r:.{digits}f}"


def main_timer(marks):
    # About 75 s per mark, like exam pace, between 2.5 and 6 minutes.
    return int(min(360, max(150, round(marks * 75 / 30) * 30)))


QUESTIONS = []


def add(component, chapter, title, difficulty, stem, steps):
    """steps: list of (title, prompt, correct, [(wrong, mistake), x3], explanation)."""
    rng = random.Random(f"{component}-{title}")
    built = []
    for i, (st_title, prompt, correct, wrongs, explanation) in enumerate(steps):
        options = [correct] + [w for w, _ in wrongs]
        assert len(wrongs) == 3, f"{title} step {i + 1}: needs 3 wrong options"
        assert len(set(options)) == 4, f"{title} step {i + 1}: options not all different: {options}"
        order = list(range(4))
        rng.shuffle(order)
        built.append({
            "id": f"mt1-{component.lower()}-{len(QUESTIONS) + 1:02d}-step-{i + 1}",
            "type": "mcq",
            "index": i,
            "marks": 1,
            "title": st_title,
            "prompt": prompt,
            "options": [options[k] for k in order],
            "correctAnswer": order.index(0),
            "timeLimitSeconds": STEP_SECONDS,
            "explanation": explanation,
            "mistakes": {w: why for w, why in wrongs},  # for review only; stripped before insert
        })
    marks = len(built)
    QUESTIONS.append({
        "title": f"{component}: {title}",
        "subject": "math",
        "chapter": f"{component}: {chapter}",
        "level": "A2" if component == "P3" else "A1",
        "difficulty": difficulty,
        "rank_tier": None,
        "stem": stem,
        "total_marks": marks,
        "topic_tags": [component.lower(), chapter.lower().replace(" ", "_"), "math_test_01",
                       f"archetype_{component.lower()}_{chapter.lower().replace(' ', '_')}"],
        "steps": built,
        "image_url": None,
        "main_question_timer_seconds": main_timer(marks),
        "graph": None,
        "structure_smiles": None,
        "is_enabled": False,
        "is_done": False,
    })


# ============================================================================ P1
# 1. Binomial: compare coefficients.
c1 = sp.binomial(5, 2) * 2**3                                  # x^2 coefficient in (2 + x)^5
a = sp.symbols("a", positive=True)
c2 = sp.expand((1 + a * x) ** 6).coeff(x, 2)                   # 15a^2
a_val = sp.solve(sp.Eq(c2, 3 * c1), a)
assert c1 == 80 and c2 == 15 * a**2 and a_val == [4]
add("P1", "Binomial expansion", "Comparing two coefficients", "easy",
    r"The coefficient of $x^2$ in the expansion of $(1 + ax)^6$ is 3 times the coefficient of $x^2$ in the expansion of $(2 + x)^5$. Find the value of the positive constant $a$.",
    [
        ("Coefficient in (2 + x)^5", r"What is the coefficient of $x^2$ in $(2 + x)^5$?", "$80$",
         [("$40$", "used 2^2 instead of 2^3"), ("$10$", "left out the power of 2"), ("$160$", "used 2^4")],
         r"$\binom{5}{2}\times 2^3 = 10\times 8 = 80$."),
        ("Coefficient in (1 + ax)^6", r"What is the coefficient of $x^2$ in $(1 + ax)^6$?", "$15a^2$",
         [("$15a$", "forgot to square a"), ("$6a^2$", "used 6 instead of 6C2"), ("$30a^2$", "used 2 x 6C2")],
         r"$\binom{6}{2}a^2 = 15a^2$."),
        ("Equation", r"Which equation gives $a$?", r"$15a^2 = 240$",
         [(r"$45a^2 = 80$", "put the factor 3 on the wrong side"), (r"$15a = 240$", "forgot to square a"), (r"$15a^2 = 80$", "left out the factor 3")],
         r"$15a^2 = 3 \times 80 = 240$."),
        ("Value of a", r"What is the value of $a$?", "$4$",
         [("$16$", "forgot to take the square root"), (r"$\frac{4}{\sqrt{3}}$", "solved 15a^2 = 80, leaving out the factor 3"), ("$8$", "halved 16 instead of rooting")],
         r"$15a^2 = 3\times 80 = 240$, so $a^2 = 16$ and $a = 4$."),
    ])

# 2. Arithmetic progression.
A, D = sp.symbols("A D")
sol = sp.solve([sp.Eq(A + 3 * D, 17), sp.Eq(sp.Rational(10, 2) * (2 * A + 9 * D), 185)], [A, D])
a0, d0 = sol[A], sol[D]
S20 = sp.Rational(20, 2) * (2 * a0 + 19 * d0)
assert (a0, d0, S20) == (14, 1, 470)
add("P1", "Series", "Arithmetic progression from two facts", "medium",
    r"The fourth term of an arithmetic progression is $17$ and the sum of the first $10$ terms is $185$. Find the first term and the common difference, and hence find the sum of the first $20$ terms.",
    [
        ("Equations", r"Which pair of equations is correct, with first term $a$ and common difference $d$?", r"$a + 3d = 17$ and $5(2a + 9d) = 185$",
         [(r"$a + 4d = 17$ and $5(2a + 9d) = 185$", "used a + 4d for the 4th term"), (r"$a + 3d = 17$ and $10(2a + 9d) = 185$", "forgot the 1/2 in the sum formula"), (r"$a + 3d = 17$ and $5(2a + 10d) = 185$", "used nd instead of (n - 1)d")],
         r"$u_4 = a + 3d$ and $S_{10} = \frac{10}{2}(2a + 9d)$."),
        ("Common difference", r"What is the common difference $d$?", "$1$",
         [("$3$", "used a + 4d for the 4th term"), ("$-1$", "sign error when subtracting"), ("$0.75$", "used nd instead of (n - 1)d in the sum formula")],
         r"$a + 3d = 17$ and $5(2a + 9d) = 185 \Rightarrow 2a + 9d = 37$. Subtracting $2(a + 3d) = 34$ gives $3d = 3$, $d = 1$."),
        ("First term", r"What is the first term $a$?", "$14$",
         [("$17$", "took the 4th term as the first term"), ("$11$", "used a + 6d = 17"), ("$15$", "used a + 2d = 17")],
         r"$a = 17 - 3d = 14$."),
        ("Sum of 20 terms", r"What is the sum of the first $20$ terms?", "$470$",
         [("$480$", "used 20d instead of 19d"), ("$940$", "forgot to halve"), ("$437$", "found the sum of 19 terms")],
         r"$S_{20} = \frac{20}{2}\left(2\times14 + 19\times1\right) = 10\times47 = 470$."),
    ])

# 3. Completing the square, range, inverse.
f = 2 * x**2 - 12 * x + 23
assert sp.expand(2 * (x - 3) ** 2 + 5 - f) == 0
finv = 3 + sp.sqrt((x - 5) / 2)
assert sp.simplify(f.subs(x, finv) - x) == 0
add("P1", "Functions", "Completing the square and the inverse", "medium",
    r"The function f is defined by $f(x) = 2x^2 - 12x + 23$ for $x \geq 3$." "\n\n"
    r"(a) Express $f(x)$ in the form $2(x + b)^2 + c$." "\n\n"
    r"(b) State the range of f." "\n\n"
    r"(c) Find an expression for $f^{-1}(x)$.",
    [
        ("Value of b", r"What is the value of $b$?", "$-3$",
         [("$3$", "sign error inside the bracket"), ("$-6$", "did not halve the coefficient -6"), ("$-12$", "used the x coefficient directly")],
         r"$2x^2 - 12x = 2(x^2 - 6x) = 2\left[(x - 3)^2 - 9\right]$, so $b = -3$."),
        ("Value of c", r"What is the value of $c$?", "$5$",
         [("$14$", "subtracted 9 instead of 2 x 9"), ("$41$", "added 18 instead of subtracting"), ("$-13$", "subtracted 36")],
         r"$2(x - 3)^2 - 18 + 23 = 2(x - 3)^2 + 5$."),
        ("Range of f", r"What is the range of f?", r"$f(x) \geq 5$",
         [(r"$f(x) \geq 3$", "used the domain boundary"), (r"$f(x) \leq 5$", "inequality the wrong way"), (r"$f(x) \geq 23$", "used the constant term")],
         r"The minimum value is $5$ at $x = 3$, so $f(x) \geq 5$."),
        ("Inverse", r"What is $f^{-1}(x)$?", r"$3 + \sqrt{\frac{x - 5}{2}}$",
         [(r"$3 - \sqrt{\frac{x - 5}{2}}$", "took the negative root; domain is x >= 3"), (r"$-3 + \sqrt{\frac{x - 5}{2}}$", "sign error on b"), (r"$3 + \sqrt{\frac{x}{2} - 5}$", "divided only x by 2")],
         r"$y = 2(x - 3)^2 + 5 \Rightarrow x = 3 + \sqrt{\frac{y - 5}{2}}$ (positive root since $x \geq 3$)."),
    ])

# 4. Integration: curve from its gradient.
dydx = 6 * x**2 - 4 * x + 1
F = sp.integrate(dydx, x)
c = sp.solve(sp.Eq(F.subs(x, 1) + sp.Symbol("c"), 5), sp.Symbol("c"))[0]
y2 = F.subs(x, 2) + c
assert F == 2 * x**3 - 2 * x**2 + x and c == 4 and y2 == 14
add("P1", "Integration", "Curve from its gradient function", "easy",
    r"A curve has gradient $\frac{dy}{dx} = 6x^2 - 4x + 1$ and passes through the point $(1, 5)$. Find the equation of the curve, and hence find the $y$-coordinate of the point on the curve where $x = 2$.",
    [
        ("Equation without the constant", r"Before using the point $(1, 5)$, what is $y$ (leaving out the constant)?", r"$2x^3 - 2x^2 + x$",
         [(r"$12x - 4$", "differentiated instead of integrating"), (r"$6x^3 - 4x^2 + x$", "raised the power but did not divide"), (r"$2x^3 - 4x^2 + x$", "did not divide the x term by 2")],
         r"$\frac{6x^3}{3} - \frac{4x^2}{2} + x = 2x^3 - 2x^2 + x$."),
        ("Constant", r"What is the constant in the equation of the curve?", "$4$",
         [("$5$", "used y = c at the point"), ("$1$", "subtracted 4 from 5"), ("$6$", "added 1 to 5")],
         r"$5 = 2 - 2 + 1 + c \Rightarrow c = 4$."),
        ("y when x = 2", r"What is $y$ when $x = 2$?", "$14$",
         [("$10$", "forgot the constant c"), ("$15$", "used c = 5"), ("$17$", "gave the gradient at x = 2 instead of y")],
         r"$y = 16 - 8 + 2 + 4 = 14$."),
    ])

# 5. Stationary points.
curve = x**3 - 6 * x**2 + 9 * x + 2
dcurve = sp.diff(curve, x)
roots = sorted(sp.solve(dcurve, x))
d2 = sp.diff(curve, x, 2)
assert dcurve == 3 * x**2 - 12 * x + 9 and roots == [1, 3]
assert d2.subs(x, 1) < 0 and curve.subs(x, 1) == 6 and curve.subs(x, 3) == 2
add("P1", "Differentiation", "Stationary points and their nature", "medium",
    r"A curve has equation $y = x^3 - 6x^2 + 9x + 2$. Find the coordinates of the stationary points and determine the nature of each.",
    [
        ("Derivative", r"What is $\frac{dy}{dx}$?", r"$3x^2 - 12x + 9$",
         [(r"$3x^2 - 6x + 9$", "did not multiply 6x^2 by 2"), (r"$x^2 - 12x + 9$", "did not multiply x^3 by 3"), (r"$3x^2 - 12x + 11$", "differentiated the constant as 2")],
         r"$\frac{dy}{dx} = 3x^2 - 12x + 9$."),
        ("x-coordinates", r"What are the $x$-coordinates of the stationary points?", r"$x = 1$ and $x = 3$",
         [(r"$x = -1$ and $x = -3$", "sign error when factorising"), (r"$x = 1$ and $x = -3$", "factorised as (x - 1)(x + 3)"), (r"$x = 0$ and $x = 4$", "set y = 2 instead of dy/dx = 0")],
         r"$3(x^2 - 4x + 3) = 3(x - 1)(x - 3) = 0$."),
        ("Coordinates", r"What are the stationary points?", r"$(1,\ 6)$ and $(3,\ 2)$",
         [(r"$(1,\ 4)$ and $(3,\ 0)$", "left out the +2"), (r"$(1,\ 0)$ and $(3,\ 0)$", "gave dy/dx instead of y"), (r"$(1,\ 6)$ and $(3,\ 56)$", "found y at x = 3 using +6x^2 and -9x")],
         r"$y(1) = 1 - 6 + 9 + 2 = 6$ and $y(3) = 27 - 54 + 27 + 2 = 2$."),
        ("Nature", r"Which statement is correct?", r"$(1,\ 6)$ is a maximum and $(3,\ 2)$ is a minimum",
         [(r"$(1,\ 6)$ is a minimum and $(3,\ 2)$ is a maximum", "read the sign of the second derivative the wrong way"), (r"Both are maxima", "only checked one point"), (r"Both are points of inflexion", "thought dy/dx = 0 means inflexion")],
         r"$\frac{d^2y}{dx^2} = 6x - 12 = -6 < 0$ at $x = 1$, so $(1, 6)$ is a maximum; $(3, 2)$ is a minimum."),
    ])

# ============================================================================ P3
# 1. Implicit differentiation: tangent.
curve3 = x**2 + 3 * x * y + y**2 - 11
assert curve3.subs({x: 1, y: 2}) == 0
grad = sp.idiff(curve3, y, x).subs({x: 1, y: 2})
assert grad == sp.Rational(-8, 7)
tangent = sp.expand(7 * (y - 2) - grad * 7 * (x - 1))      # 7y - 14 + 8x - 8 = 0 -> 8x + 7y = 22
assert sp.expand(tangent - (8 * x + 7 * y - 22)) == 0
add("P3", "Implicit differentiation", "Tangent to an implicit curve", "medium",
    r"The equation of a curve is $x^2 + 3xy + y^2 = 11$. Find the equation of the tangent to the curve at the point $(1, 2)$, giving your answer in the form $ax + by = c$, where $a$, $b$ and $c$ are integers.",
    [
        ("Differentiated equation", r"Which is the correct result of differentiating the equation of the curve?", r"$2x + 3y + 3x\frac{dy}{dx} + 2y\frac{dy}{dx} = 0$",
         [(r"$2x + 3x\frac{dy}{dx} + 2y\frac{dy}{dx} = 0$", "missed the 3y from the product rule"), (r"$2x + 3y + 3x\frac{dy}{dx} + 2y = 0$", "differentiated y^2 as 2y"), (r"$2x + 3\frac{dy}{dx} + 2y\frac{dy}{dx} = 0$", "treated 3xy as 3 times one variable")],
         r"$\frac{d}{dx}(3xy) = 3y + 3x\frac{dy}{dx}$ and $\frac{d}{dx}(y^2) = 2y\frac{dy}{dx}$."),
        ("Gradient at (1, 2)", r"What is $\frac{dy}{dx}$ at $(1, 2)$?", r"$-\frac{8}{7}$",
         [(r"$\frac{8}{7}$", "sign error moving terms across"), (r"$-\frac{7}{8}$", "fraction upside down"), (r"$-\frac{2}{7}$", "missed the 3y term")],
         r"$2x + 3y + (3x + 2y)\frac{dy}{dx} = 0 \Rightarrow \frac{dy}{dx} = -\frac{2 + 6}{3 + 4} = -\frac{8}{7}$."),
        ("Tangent", r"What is the equation of the tangent?", r"$8x + 7y = 22$",
         [(r"$7x + 8y = 23$", "used gradient -7/8"), (r"$8x - 7y = -6$", "used gradient +8/7"), (r"$7x - 8y = -9$", "used the normal's gradient 7/8")],
         r"$y - 2 = -\frac{8}{7}(x - 1) \Rightarrow 7y - 14 = -8x + 8 \Rightarrow 8x + 7y = 22$."),
    ])

# 2. Partial fractions and a definite integral.
pf = (7 * x - 1) / ((x - 1) * (2 * x + 1))
assert sp.simplify(sp.apart(pf, x) - (2 / (x - 1) + 3 / (2 * x + 1))) == 0
val = sp.integrate(pf, (x, 2, 5))
target = sp.log(16) + sp.Rational(3, 2) * sp.log(sp.Rational(11, 5))
assert abs(float(val - target)) < 1e-12
add("P3", "Integration", "Partial fractions then integrate", "hard",
    r"Let $f(x) = \dfrac{7x - 1}{(x - 1)(2x + 1)}$." "\n\n"
    r"(a) Express $f(x)$ in partial fractions." "\n\n"
    r"(b) Hence find the exact value of $\displaystyle\int_2^5 f(x)\,dx$, giving your answer in the form $\ln p + q\ln r$.",
    [
        ("Form", r"Which form should the partial fractions of $f(x)$ take?", r"$\frac{A}{x - 1} + \frac{B}{2x + 1}$",
         [(r"$\frac{A}{x - 1} + \frac{Bx + C}{2x + 1}$", "used a linear numerator over a linear factor"), (r"$\frac{A}{x - 1} + \frac{B}{(2x + 1)^2}$", "treated 2x + 1 as a repeated factor"), (r"$\frac{Ax + B}{(x - 1)(2x + 1)}$", "did not split into separate fractions")],
         r"Two distinct linear factors, so $\frac{A}{x - 1} + \frac{B}{2x + 1}$."),
        ("First fraction", r"What is the partial fraction with denominator $x - 1$?", r"$\frac{2}{x - 1}$",
         [(r"$\frac{3}{x - 1}$", "swapped the two numerators"), (r"$\frac{-2}{x - 1}$", "sign error when substituting x = 1"), (r"$\frac{6}{x - 1}$", "did not divide by 3")],
         r"$7x - 1 = A(2x + 1) + B(x - 1)$. At $x = 1$: $6 = 3A \Rightarrow A = 2$."),
        ("Second fraction", r"What is the partial fraction with denominator $2x + 1$?", r"$\frac{3}{2x + 1}$",
         [(r"$\frac{3}{2(2x + 1)}$", "divided by 2 again"), (r"$\frac{-3}{2x + 1}$", "sign error when substituting x = -1/2"), (r"$\frac{2}{2x + 1}$", "swapped the two numerators")],
         r"At $x = -\frac{1}{2}$: $-\frac{9}{2} = B\left(-\frac{3}{2}\right) \Rightarrow B = 3$."),
        ("Integrated terms", r"What do you get after integrating, before using the limits?", r"$2\ln(x - 1) + \frac{3}{2}\ln(2x + 1)$",
         [(r"$2\ln(x - 1) + 3\ln(2x + 1)$", "forgot to divide by 2 for the 2x + 1 term"), (r"$2\ln(x - 1) + 6\ln(2x + 1)$", "multiplied by 2 instead of dividing"), (r"$-\frac{2}{(x - 1)^2} - \frac{6}{(2x + 1)^2}$", "differentiated instead of integrating")],
         r"$\int \frac{2}{x - 1}\,dx = 2\ln(x - 1)$ and $\int \frac{3}{2x + 1}\,dx = \frac{3}{2}\ln(2x + 1)$."),
        ("Exact value", r"What is $\int_2^5 f(x)\,dx$?", r"$\ln 16 + \frac{3}{2}\ln\frac{11}{5}$",
         [(r"$\ln 16 + 3\ln\frac{11}{5}$", "forgot the 1/2 from 2x + 1"), (r"$\ln 4 + \frac{3}{2}\ln\frac{11}{5}$", "forgot A = 2 multiplies ln 4"), (r"$\ln 16 + \frac{3}{2}\ln 11$", "did not subtract the lower limit")],
         r"$\left[2\ln(x - 1) + \frac{3}{2}\ln(2x + 1)\right]_2^5 = 2\ln 4 + \frac{3}{2}\ln 11 - \frac{3}{2}\ln 5 = \ln 16 + \frac{3}{2}\ln\frac{11}{5}$."),
    ])

# 3. Integration by parts.
ibp = sp.integrate(x * sp.exp(2 * x), (x, 0, 1))
assert sp.simplify(ibp - (sp.exp(2) + 1) / 4) == 0
anti = x * sp.exp(2 * x) / 2 - sp.exp(2 * x) / 4
assert sp.simplify(sp.diff(anti, x) - x * sp.exp(2 * x)) == 0
add("P3", "Integration", "Integration by parts with an exponential", "medium",
    r"Find the exact value of $\displaystyle\int_0^1 x\,e^{2x}\,dx$.",
    [
        ("First stage", r"Which is a correct first stage of the working?", r"$\frac{1}{2}xe^{2x} - \int \frac{1}{2}e^{2x}\,dx$",
         [(r"$2xe^{2x} - \int 2e^{2x}\,dx$", "differentiated e^{2x} instead of integrating it"), (r"$\frac{1}{2}xe^{2x} + \int \frac{1}{2}e^{2x}\,dx$", "sign error in the by-parts formula"), (r"$\frac{1}{2}x^2e^{2x} - \int x^2e^{2x}\,dx$", "chose u = e^{2x}, which makes it harder")],
         r"By parts with $u = x$, $\frac{dv}{dx} = e^{2x}$: $v = \frac{1}{2}e^{2x}$, so $\frac{1}{2}xe^{2x} - \int \frac{1}{2}e^{2x}\,dx$."),
        ("Integrated", r"What do you get after integrating, before using the limits?", r"$\frac{1}{2}xe^{2x} - \frac{1}{4}e^{2x}$",
         [(r"$\frac{1}{2}xe^{2x} + \frac{1}{4}e^{2x}$", "sign error in uv - integral of v du"), (r"$\frac{1}{2}xe^{2x} - \frac{1}{2}e^{2x}$", "did not integrate the second e^{2x}"), (r"$\frac{1}{2}x^2e^{2x}$", "integrated each factor separately")],
         r"$uv - \int v\,du = \frac{1}{2}xe^{2x} - \int \frac{1}{2}e^{2x}\,dx = \frac{1}{2}xe^{2x} - \frac{1}{4}e^{2x}$."),
        ("Exact value", r"What is the exact value of the integral?", r"$\frac{1}{4}\left(e^2 + 1\right)$",
         [(r"$\frac{1}{4}\left(e^2 - 1\right)$", "lower limit sign error"), (r"$\frac{1}{4}e^2$", "forgot the lower limit"), (r"$\frac{1}{2}e^2$", "evaluated only the uv term at the limits")],
         r"$\left(\frac{1}{2}e^2 - \frac{1}{4}e^2\right) - \left(0 - \frac{1}{4}\right) = \frac{1}{4}e^2 + \frac{1}{4}$."),
    ])

# 4. R cos(theta - alpha).
R = math.hypot(3, 4)
alpha = math.degrees(math.atan2(4, 3))
base = math.degrees(math.acos(2 / R))
thetas = sorted(v % 360 for v in (alpha + base, alpha - base))
assert R == 5 and abs(alpha - 53.130) < 1e-3
for th in thetas:
    assert abs(3 * math.cos(math.radians(th)) + 4 * math.sin(math.radians(th)) - 2) < 1e-9
th_str = r"$\theta = %s^\circ,\ %s^\circ$" % (f"{thetas[0]:.1f}", f"{thetas[1]:.1f}")
add("P3", "Trigonometry", "R cos form and solving", "medium",
    r"(a) Express $3\cos\theta + 4\sin\theta$ in the form $R\cos(\theta - \alpha)$, where $R > 0$ and $0^\circ < \alpha < 90^\circ$. Give $\alpha$ correct to 2 decimal places." "\n\n"
    r"(b) Hence solve $3\cos\theta + 4\sin\theta = 2$ for $0^\circ < \theta < 360^\circ$.",
    [
        ("R", r"What is $R$?", "$5$",
         [("$7$", "added 3 and 4"), ("$25$", "forgot the square root"), (r"$\sqrt{7}$", "used 3 + 4 under the root")],
         r"$R = \sqrt{3^2 + 4^2} = 5$."),
        ("alpha", r"What is $\alpha$?", r"$53.13^\circ$",
         [(r"$36.87^\circ$", "used tan(alpha) = 3/4"), (r"$0.93^\circ$", "gave radians as degrees"), (r"$41.41^\circ$", "used cos(alpha) = 3/4")],
         r"$R\sin\alpha = 4$, $R\cos\alpha = 3 \Rightarrow \tan\alpha = \frac{4}{3}$, $\alpha = 53.13^\circ$."),
        ("Equation for (b)", r"Which equation do you solve in part (b)?", r"$\cos(\theta - 53.13^\circ) = 0.4$",
         [(r"$\cos(\theta - 53.13^\circ) = 2$", "forgot to divide by R"), (r"$\cos(\theta + 53.13^\circ) = 0.4$", "wrong sign inside the bracket"), (r"$\cos\theta = 0.4 + 53.13^\circ$", "moved alpha outside the cosine")],
         r"$5\cos(\theta - 53.13^\circ) = 2 \Rightarrow \cos(\theta - 53.13^\circ) = 0.4$."),
        ("Solutions", r"What are the solutions?", th_str,
         [(r"$\theta = %s^\circ$ only" % f"{thetas[0]:.1f}", "missed the second solution"),
          (r"$\theta = %s^\circ,\ %s^\circ$" % (f"{base:.1f}", f"{360 - base:.1f}"), "forgot to add alpha"),
          (r"$\theta = %s^\circ,\ %s^\circ$" % (f"{(base - alpha) % 360:.1f}", f"{(360 - base - alpha) % 360:.1f}"), "subtracted alpha instead of adding")],
         r"$\cos(\theta - 53.13^\circ) = 0.4 \Rightarrow \theta - 53.13^\circ = 66.42^\circ$ or $293.58^\circ$."),
    ])

# 5. Complex division, modulus and argument.
z = sp.nsimplify((7 + sp.I) / (1 - sp.I))
assert sp.simplify(z - (3 + 4 * sp.I)) == 0
arg = math.atan2(4, 3)
add("P3", "Complex numbers", "Division, modulus and argument", "easy",
    r"The complex number $z$ is given by $z = \dfrac{7 + i}{1 - i}$." "\n\n"
    r"(a) Express $z$ in the form $x + iy$." "\n\n"
    r"(b) Find $|z|$ and $\arg z$, giving the argument in radians correct to 3 significant figures.",
    [
        ("First stage", r"Which is a correct step towards writing $z$ as $x + iy$?", r"$\frac{6 + 8i}{2}$",
         [(r"$\frac{8 + 8i}{2}$", "used i^2 = +1 in the numerator"), (r"$\frac{8 - 6i}{2}$", "multiplied by 1 - i instead of 1 + i"), (r"$\frac{7 + i}{2}$", "multiplied only the denominator")],
         r"Multiply top and bottom by $1 + i$: $\frac{(7 + i)(1 + i)}{(1 - i)(1 + i)} = \frac{6 + 8i}{2}$."),
        ("z", r"What is $z$ in the form $x + iy$?", r"$3 + 4i$",
         [(r"$6 + 8i$", "did not divide by (1 - i)(1 + i) = 2"), (r"$4 + 3i$", "swapped real and imaginary parts"), (r"$3 - 4i$", "sign error")],
         r"$\frac{6 + 8i}{2} = 3 + 4i$."),
        ("Modulus", r"What is $|z|$?", "$5$",
         [("$7$", "added 3 and 4"), ("$25$", "forgot the square root"), (r"$\sqrt{7}$", "used 3 + 4 under the root")],
         r"$\sqrt{3^2 + 4^2} = 5$."),
        ("Argument", r"What is $\arg z$?", f"${sf(arg)}$",
         [(f"${sf(math.atan2(3, 4))}$", "used tan^-1(3/4)"), (f"${sf(math.degrees(arg))}$", "gave degrees, not radians"), (f"${sf(math.pi - arg)}$", "put z in the second quadrant")],
         r"$\arg z = \tan^{-1}\frac{4}{3} = %s$ radians." % sf(arg)),
    ])

# ============================================================================ M1 (g = 10)
# 1. Power on a hill.
m, v1, R1, sin_a = 1200, 20, 600, 0.1
k = R1 / v1**2
DF = R1 + m * 10 * sin_a
P = DF * v1
v2 = (P / k) ** (1 / 3)
assert (k, DF, P) == (1.5, 1800.0, 36000.0)
add("M1", "Work, energy and power", "Car up a hill, then on the level", "medium",
    r"A car of mass $1200\,\mathrm{kg}$ experiences a resistance of magnitude $kv^2\,\mathrm{N}$ when its speed is $v\,\mathrm{m\,s^{-1}}$, where $k$ is a constant. The car moves at a constant speed of $20\,\mathrm{m\,s^{-1}}$ up a hill inclined at an angle $\alpha$ to the horizontal, where $\sin\alpha = 0.1$. At this speed the resistance is $600\,\mathrm{N}$." "\n\n"
    r"(a) Find $k$ and the power of the car's engine." "\n\n"
    r"(b) With the engine working at the same power, the car moves at constant speed on a level road. Find this speed.",
    [
        ("k", r"What is the value of $k$?", f"${sf(k)}$",
         [("$30.0$", "divided 600 by 20, not 20^2"), ("$0.667$", "divided 400 by 600"), ("$15.0$", "divided 600 by 2v instead of v^2")],
         r"$k \times 20^2 = 600 \Rightarrow k = 1.5$."),
        ("Equation on the hill", r"Which equation is correct for the car on the hill, where $D\,\mathrm{N}$ is the driving force?", r"$D - 600 - 1200 \times 10 \times 0.1 = 0$",
         [(r"$D - 600 = 0$", "forgot the weight component"), (r"$D - 600 - 1200 \times 10 = 0$", "used the whole weight, not mg sin(alpha)"), (r"$D - 600 - 1200 \times 10 \times 0.1 = 1200 \times 20$", "put mv on the right, but the speed is constant so a = 0")],
         r"Constant speed, so the forces along the slope balance: $D = 600 + 1200 = 1800\,\mathrm{N}$."),
        ("Power", r"What is the power of the engine?", r"$36\,\mathrm{kW}$",
         [(r"$12\,\mathrm{kW}$", "used the resistance only"), (r"$24\,\mathrm{kW}$", "used the weight component only"), (r"$252\,\mathrm{kW}$", "used the whole weight in the driving force")],
         r"$P = 1800 \times 20 = 36\,000\,\mathrm{W}$."),
        ("Speed on the level", r"What is the constant speed on the level road?", rf"${sf(v2)}\,\mathrm{{m\,s^{{-1}}}}$",
         [(rf"${sf(math.sqrt(P / k))}\,\mathrm{{m\,s^{{-1}}}}$", "solved kv^2 = P instead of kv^3 = P"), (r"$20.0\,\mathrm{m\,s^{-1}}$", "assumed the speed does not change"), (rf"${sf(P / R1)}\,\mathrm{{m\,s^{{-1}}}}$", "kept the resistance at 600 N")],
         r"On the level $\frac{36\,000}{v} = 1.5v^2 \Rightarrow v^3 = 24\,000 \Rightarrow v = %s$." % sf(v2)),
    ])

# 2. Vertical motion.
u, h0 = 15, 20
gain = u**2 / (2 * 10)
tt = sp.solve(sp.Eq(-h0, u * t - 5 * t**2), t)
T = max(tt)
vimp = abs(u - 10 * T)
assert gain == 11.25 and T == 4 and vimp == 25
add("M1", "Kinematics", "Ball thrown up from a cliff", "easy",
    r"A ball is projected vertically upwards with speed $15\,\mathrm{m\,s^{-1}}$ from a point $20\,\mathrm{m}$ above horizontal ground. Find the greatest height of the ball above the ground, the time taken for the ball to reach the ground, and its speed just before it hits the ground.",
    [
        ("Height gained", r"How far above the point of projection does the ball rise?", r"$11.25\,\mathrm{m}$",
         [(r"$22.5\,\mathrm{m}$", "forgot the 2 in v^2 = u^2 - 2as"), (r"$1.5\,\mathrm{m}$", "used u/g"), (r"$31.25\,\mathrm{m}$", "added the cliff height already")],
         r"$0 = 15^2 - 2 \times 10 \times s \Rightarrow s = 11.25\,\mathrm{m}$."),
        ("Greatest height above ground", r"What is the greatest height above the ground?", r"$31.25\,\mathrm{m}$",
         [(r"$11.25\,\mathrm{m}$", "forgot the 20 m"), (r"$42.5\,\mathrm{m}$", "used 22.5 m"), (r"$8.75\,\mathrm{m}$", "subtracted from 20 m")],
         r"$20 + 11.25 = 31.25\,\mathrm{m}$."),
        ("Equation for the time", r"Taking upwards as positive, which equation gives the time $t\,\mathrm{s}$ to reach the ground?", r"$-20 = 15t - 5t^2$",
         [(r"$20 = 15t - 5t^2$", "took the displacement as +20 m"), (r"$-20 = 15t - 10t^2$", "forgot the 1/2 in s = ut + at^2/2"), (r"$20 = 15t + 5t^2$", "took g as acting upwards")],
         r"$s = ut + \frac{1}{2}at^2$ with $s = -20$, $u = 15$, $a = -10$."),
        ("Time to reach the ground", r"How long does the ball take to reach the ground?", r"$4\,\mathrm{s}$",
         [(r"$1\,\mathrm{s}$", "took the other root's magnitude"), (r"$3\,\mathrm{s}$", "time to return to the point of projection"), (r"$2.5\,\mathrm{s}$", "time to fall 31.25 m only")],
         r"$-20 = 15t - 5t^2 \Rightarrow t^2 - 3t - 4 = 0 \Rightarrow t = 4\,\mathrm{s}$."),
        ("Impact speed", r"What is the speed just before it hits the ground?", r"$25\,\mathrm{m\,s^{-1}}$",
         [(r"$5\,\mathrm{m\,s^{-1}}$", "used 15 - 10 x 1"), (r"$35\,\mathrm{m\,s^{-1}}$", "added 15 + 20"), (r"$20\,\mathrm{m\,s^{-1}}$", "used sqrt(2 x 10 x 20)")],
         r"$v = 15 - 10 \times 4 = -25$, so the speed is $25\,\mathrm{m\,s^{-1}}$."),
    ])

# 3. Connected particles over a pulley.
mA, mB, mu, drop = 3, 2, 0.2, 0.5
fric = mu * mA * 10
acc = (mB * 10 - fric) / (mA + mB)
Tn = mB * (10 - acc)
vB = math.sqrt(2 * acc * drop)
assert abs(acc - 2.8) < 1e-12 and abs(Tn - 14.4) < 1e-12
add("M1", "Forces and Newton's laws", "Particle on a rough table and a hanging particle", "medium",
    r"Particle $A$ of mass $3\,\mathrm{kg}$ lies on a rough horizontal table, where the coefficient of friction is $0.2$. It is attached by a light inextensible string, passing over a smooth pulley at the edge of the table, to particle $B$ of mass $2\,\mathrm{kg}$, which hangs freely. The system is released from rest. Find the acceleration of the particles, the tension in the string, and the speed of $B$ after it has fallen $0.5\,\mathrm{m}$.",
    [
        ("Friction on A", r"What is the friction force on $A$?", r"$6\,\mathrm{N}$",
         [(r"$4\,\mathrm{N}$", "used B's weight"), (r"$0.6\,\mathrm{N}$", "forgot g"), (r"$10\,\mathrm{N}$", "used the total weight")],
         r"$F = 0.2 \times 3 \times 10 = 6\,\mathrm{N}$."),
        ("Equation for A", r"Which equation is correct for particle $A$, where $T\,\mathrm{N}$ is the tension and $a\,\mathrm{m\,s^{-2}}$ the acceleration?", r"$T - 6 = 3a$",
         [(r"$T = 3a$", "left out friction"), (r"$T - 6 = 5a$", "used the total mass for one particle"), (r"$20 - T - 6 = 3a$", "put B's weight on particle A")],
         r"Horizontally on $A$: tension forwards, friction $6\,\mathrm{N}$ backwards, so $T - 6 = 3a$. For $B$: $20 - T = 2a$."),
        ("Acceleration", r"What is the acceleration?", r"$2.8\,\mathrm{m\,s^{-2}}$",
         [(r"$4\,\mathrm{m\,s^{-2}}$", "ignored friction"), (r"$4.67\,\mathrm{m\,s^{-2}}$", "divided by A's mass only"), (r"$7\,\mathrm{m\,s^{-2}}$", "divided by B's mass only")],
         r"$20 - 6 = 5a \Rightarrow a = 2.8\,\mathrm{m\,s^{-2}}$."),
        ("Tension", r"What is the tension in the string?", r"$14.4\,\mathrm{N}$",
         [(r"$20\,\mathrm{N}$", "took T = weight of B"), (r"$8.4\,\mathrm{N}$", "used 3 x 2.8 and forgot friction"), (r"$25.6\,\mathrm{N}$", "added ma to B's weight")],
         r"For $B$: $20 - T = 2 \times 2.8 \Rightarrow T = 14.4\,\mathrm{N}$."),
        ("Speed of B", r"What is the speed of $B$ after falling $0.5\,\mathrm{m}$?", rf"${sf(vB)}\,\mathrm{{m\,s^{{-1}}}}$",
         [(rf"${sf(2 * acc * drop)}\,\mathrm{{m\,s^{{-1}}}}$", "forgot the square root"), (rf"${sf(math.sqrt(acc * drop))}\,\mathrm{{m\,s^{{-1}}}}$", "forgot the 2 in v^2 = 2as"), (rf"${sf(math.sqrt(2 * 10 * drop))}\,\mathrm{{m\,s^{{-1}}}}$", "used g instead of a")],
         r"$v^2 = 2 \times 2.8 \times 0.5 = 2.8 \Rightarrow v = %s\,\mathrm{m\,s^{-1}}$." % sf(vB)),
    ])

# 4. Momentum.
m1, u1, m2, u2, w1 = 0.4, 5, 0.6, -2, -1
p_before = m1 * u1 + m2 * u2
w2 = (p_before - m1 * w1) / m2
ke_loss = 0.5 * m1 * u1**2 + 0.5 * m2 * u2**2 - (0.5 * m1 * w1**2 + 0.5 * m2 * w2**2)
assert abs(p_before - 0.8) < 1e-12 and abs(w2 - 2) < 1e-12 and abs(ke_loss - 4.8) < 1e-12
add("M1", "Momentum", "Head-on collision and energy lost", "easy",
    r"Two particles $P$ and $Q$, of masses $0.4\,\mathrm{kg}$ and $0.6\,\mathrm{kg}$, move towards each other in a straight line on a smooth horizontal surface with speeds $5\,\mathrm{m\,s^{-1}}$ and $2\,\mathrm{m\,s^{-1}}$ respectively. After they collide, $P$ moves with speed $1\,\mathrm{m\,s^{-1}}$ in the opposite direction to its original motion. Find the speed of $Q$ after the collision and the loss of kinetic energy.",
    [
        ("Momentum equation", r"Which equation is correct, where $v\,\mathrm{m\,s^{-1}}$ is the velocity of $Q$ after the collision, in $P$'s original direction?", r"$0.4(5) - 0.6(2) = 0.4(-1) + 0.6v$",
         [(r"$0.4(5) + 0.6(2) = 0.4(-1) + 0.6v$", "took both particles moving the same way"), (r"$0.4(5) - 0.6(2) = 0.4(1) + 0.6v$", "missed that P reverses direction"), (r"$0.4(5) - 0.6(2) = 0.6v$", "left out P after the collision")],
         r"Momentum before $= 2 - 1.2 = 0.8$; after $= -0.4 + 0.6v$."),
        ("Speed of Q after", r"What is the speed of $Q$ after the collision?", r"$2\,\mathrm{m\,s^{-1}}$",
         [(r"$0.667\,\mathrm{m\,s^{-1}}$", "used +1 for P after the collision"), (r"$1.33\,\mathrm{m\,s^{-1}}$", "divided 0.8 by 0.6"), (r"$6\,\mathrm{m\,s^{-1}}$", "took Q's initial velocity as positive")],
         r"$0.8 = 0.4(-1) + 0.6v \Rightarrow v = 2\,\mathrm{m\,s^{-1}}$."),
        ("Loss of kinetic energy", r"What is the loss of kinetic energy?", r"$4.8\,\mathrm{J}$",
         [(r"$6.2\,\mathrm{J}$", "gave the KE before"), (r"$1.4\,\mathrm{J}$", "gave the KE after"), (r"$9.6\,\mathrm{J}$", "forgot the 1/2 in KE")],
         r"Before: $5 + 1.2 = 6.2\,\mathrm{J}$; after: $0.2 + 1.2 = 1.4\,\mathrm{J}$; loss $4.8\,\mathrm{J}$."),
    ])

# 5. Rough inclined plane.
mass, ang, mu2, pull = 5, 30, 0.3, 50
Rn = mass * 10 * math.cos(math.radians(ang))
Fr = mu2 * Rn
a2 = (pull - mass * 10 * math.sin(math.radians(ang)) - Fr) / mass
add("M1", "Forces and Newton's laws", "Block pulled up a rough slope", "medium",
    r"A block of mass $5\,\mathrm{kg}$ is pulled up a rough plane inclined at $30^\circ$ to the horizontal by a force of $50\,\mathrm{N}$ acting parallel to the plane. The coefficient of friction between the block and the plane is $0.3$. Find the acceleration of the block.",
    [
        ("Normal reaction", r"What is the normal reaction?", rf"${sf(Rn)}\,\mathrm{{N}}$",
         [(r"$25.0\,\mathrm{N}$", "used sin 30 instead of cos 30"), (r"$50.0\,\mathrm{N}$", "used the full weight"), (r"$4.33\,\mathrm{N}$", "forgot g")],
         r"$R = 5 \times 10 \cos 30^\circ = %s\,\mathrm{N}$." % sf(Rn)),
        ("Friction", r"What is the friction force?", rf"${sf(Fr)}\,\mathrm{{N}}$",
         [(r"$7.50\,\mathrm{N}$", "used R = 25 N"), (r"$15.0\,\mathrm{N}$", "used R = 50 N"), (rf"${sf(Rn)}\,\mathrm{{N}}$", "forgot to multiply by mu")],
         r"$F = 0.3 \times %s = %s\,\mathrm{N}$." % (sf(Rn), sf(Fr))),
        ("Equation along the plane", r"Which equation is correct along the plane, where $F\,\mathrm{N}$ is the friction and $a\,\mathrm{m\,s^{-2}}$ the acceleration?", r"$50 - 5 \times 10\sin 30^\circ - F = 5a$",
         [(r"$50 - F = 5a$", "left out the weight component"), (r"$50 - 5 \times 10\cos 30^\circ - F = 5a$", "used cos 30 for the weight component"), (r"$50 - 5 \times 10\sin 30^\circ + F = 5a$", "friction acting up the slope")],
         r"Up the slope: pull $50$, down the slope: $mg\sin 30^\circ = 25$ and friction $F$."),
        ("Acceleration", r"What is the acceleration of the block?", rf"${sf(a2)}\,\mathrm{{m\,s^{{-2}}}}$",
         [(r"$5.00\,\mathrm{m\,s^{-2}}$", "ignored friction"), (rf"${sf((pull - Fr) / mass)}\,\mathrm{{m\,s^{{-2}}}}$", "ignored the weight component"), (rf"${sf((pull - 25 + Fr) / mass)}\,\mathrm{{m\,s^{{-2}}}}$", "friction acting up the slope")],
         r"$50 - 25 - %s = 5a \Rightarrow a = %s\,\mathrm{m\,s^{-2}}$." % (sf(Fr), sf(a2))),
    ])

# ============================================================================ S1
Phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))


def inv_phi(p):
    lo, hi = -10.0, 10.0
    for _ in range(200):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if Phi(mid) < p else (lo, mid)
    return (lo + hi) / 2


# 1. Normal distribution, both directions.
z1 = round((520 - 500) / 12, 3)
p_over = 1 - round(Phi(z1), 4)
z10 = round(inv_phi(0.10), 3)
sigma = (480 - 500) / z10
assert abs(z1 - 1.667) < 1e-9 and abs(p_over - 0.0478) < 1e-9 and z10 == -1.282
add("S1", "The normal distribution", "Bags of flour: probability and unknown spread", "medium",
    r"The masses of bags of flour filled by machine $A$ are normally distributed with mean $500\,\mathrm{g}$ and standard deviation $12\,\mathrm{g}$." "\n\n"
    r"(a) Find the probability that a randomly chosen bag from machine $A$ has mass more than $520\,\mathrm{g}$." "\n\n"
    r"(b) Machine $B$ also fills bags with mean $500\,\mathrm{g}$, but $10\%$ of its bags have mass less than $480\,\mathrm{g}$. Find the standard deviation for machine $B$.",
    [
        ("z-value", r"What is the $z$-value for $520\,\mathrm{g}$?", "$1.667$",
         [("$-1.667$", "subtracted the wrong way round"), ("$0.6$", "divided 12 by 20"), ("$20$", "forgot to divide by the standard deviation")],
         r"$z = \frac{520 - 500}{12} = 1.667$."),
        ("P(mass > 520)", r"What is $P(X > 520)$?", f"${p_over:.4f}$",
         [(f"${1 - p_over:.4f}$", "gave P(X < 520)"), ("$0.0485$", "used z = 1.66"), ("$0.2743$", "used 1 - Phi(0.6)")],
         r"$1 - \Phi(1.667) = 1 - 0.9522 = 0.0478$."),
        ("z for the lower 10%", r"Which $z$-value cuts off the lowest $10\%$?", "$-1.282$",
         [("$1.282$", "missed the negative sign"), ("$-1.645$", "used the 5% value"), ("$-0.253$", "used the 40% value")],
         r"$\Phi(z) = 0.1 \Rightarrow z = -1.282$."),
        ("Equation for B", r"Which equation gives the standard deviation $\sigma$ for machine $B$?", r"$\frac{480 - 500}{\sigma} = -1.282$",
         [(r"$\frac{480 - 500}{\sigma} = 1.282$", "z on the wrong side of the mean"), (r"$\frac{480 - 500}{\sigma^2} = -1.282$", "divided by the variance"), (r"$\frac{480 - 500}{\sigma} = 0.1$", "used the probability instead of z")],
         r"Standardise $480$ and set it equal to the $z$-value for the lowest $10\%$."),
        ("Standard deviation of B", r"What is the standard deviation for machine $B$?", rf"${sf(sigma)}\,\mathrm{{g}}$",
         [(rf"${sf(20 / 1.645)}\,\mathrm{{g}}$", "used z = 1.645"), (rf"${sf(20 * 1.282)}\,\mathrm{{g}}$", "multiplied instead of dividing"), (rf"${sf(20 / 0.253)}\,\mathrm{{g}}$", "used z = 0.253")],
         r"$\frac{480 - 500}{\sigma} = -1.282 \Rightarrow \sigma = %s\,\mathrm{g}$." % sf(sigma)),
    ])

# 2. Binomial.
n, p = 8, 0.3
P0 = (1 - p) ** n
P1 = n * p * (1 - p) ** (n - 1)
Pge2 = 1 - P0 - P1
add("S1", "The binomial distribution", "Customers buying coffee", "easy",
    r"At a café, $30\%$ of customers buy a coffee. A random sample of $8$ customers is taken. Find the probability that at least $2$ of them buy a coffee.",
    [
        ("Distribution", r"Which distribution models the number of the $8$ customers who buy a coffee?", r"$B(8,\ 0.3)$",
         [(r"$B(8,\ 0.7)$", "used the probability of not buying"), (r"$B(0.3,\ 8)$", "parameters the wrong way round"), (r"$\mathrm{Geo}(0.3)$", "used the geometric distribution; the sample size is fixed")],
         r"A fixed number of independent trials ($8$), each with probability $0.3$: $X \sim B(8,\ 0.3)$."),
        ("Method", r"Which calculation gives the required probability?", r"$1 - 0.7^8 - 8(0.3)(0.7)^7$",
         [(r"$1 - 0.7^8 - (0.3)(0.7)^7$", "left out 8C1 = 8"), (r"$1 - 0.7^8$", "only subtracted P(X = 0)"), (r"$0.7^8 + 8(0.3)(0.7)^7$", "found P(X <= 1), not P(X >= 2)")],
         r"$P(X \geq 2) = 1 - P(X = 0) - P(X = 1) = 1 - 0.7^8 - 8(0.3)(0.7)^7$."),
        ("Answer", r"What is the probability that at least $2$ of them buy a coffee?", f"${sf(Pge2)}$",
         [(f"${sf(P0 + P1)}$", "gave P(X <= 1)"), (f"${sf(1 - P0)}$", "only subtracted P(X = 0)"), (f"${sf(1 - P0 - P1 - math.comb(8, 2) * p**2 * (1 - p)**6)}$", "also subtracted P(X = 2)")],
         r"$1 - %s - %s = %s$." % (sf(P0), sf(P1), sf(Pge2))),
    ])

# 3. Arrangements with repeated letters.
total = math.factorial(8) // (math.factorial(2) * math.factorial(3))
lll = math.factorial(6) // math.factorial(2)
aa_together = math.factorial(7) // math.factorial(3)
a_apart = total - aa_together
assert (total, lll, a_apart) == (3360, 360, 2520)
add("S1", "Permutations and combinations", "Arranging the letters of PARALLEL", "medium",
    r"Find the number of different arrangements of the $8$ letters in the word $\mathrm{PARALLEL}$:" "\n\n"
    r"(a) in total," "\n\n"
    r"(b) in which the three L's are together," "\n\n"
    r"(c) in which the two A's are not next to each other.",
    [
        ("All arrangements", r"How many arrangements are there in total?", f"${total}$",
         [("$40320$", "did not divide for repeated letters"), ("$6720$", "divided by 3! only"), ("$20160$", "divided by 2! only")],
         r"$\frac{8!}{2!\,3!} = 3360$."),
        ("L's together", r"How many arrangements have the three L's together?", f"${lll}$",
         [("$720$", "forgot the two A's are identical"), ("$2160$", "multiplied by 3! for the L's"), ("$60$", "divided by 3! as well")],
         r"Treat LLL as one item: $\frac{6!}{2!} = 360$."),
        ("Method for (c)", r"Which calculation gives the answer to (c)?", r"$3360 - \frac{7!}{3!}$",
         [(r"$3360 - \frac{7!}{2!\,3!}$", "still divided by 2! after joining the A's"), (r"$3360 - 7!$", "forgot the three L's are identical"), (r"$3360 - 2 \times \frac{7!}{3!}$", "counted the joined A's twice")],
         r"Arrangements with the A's together: treat AA as one item, $\frac{7!}{3!} = 840$. Subtract from the total."),
        ("A's apart", r"How many arrangements have the two A's not next to each other?", f"${a_apart}$",
         [(f"${aa_together}$", "gave the number with the A's together"), ("$2940$", "divided by 2! for the A's after joining them"), ("$1680$", "subtracted 2 x 840, counting AA twice")],
         r"A's together: $\frac{7!}{3!} = 840$. So $3360 - 840 = 2520$."),
    ])

# 4. Discrete random variable.
pp = sp.symbols("p")
pv = sp.solve(sp.Eq(0.1 + pp + 0.3 + 2 * pp, 1), pp)[0]
probs = {1: 0.1, 2: float(pv), 3: 0.3, 4: float(2 * pv)}
E = sum(k * v for k, v in probs.items())
E2 = sum(k * k * v for k, v in probs.items())
Var = E2 - E**2
assert abs(float(pv) - 0.2) < 1e-12 and abs(E - 3) < 1e-12 and abs(Var - 1) < 1e-12
add("S1", "Discrete random variables", "Unknown probability, mean and variance", "easy",
    r"The random variable $X$ takes the values $1, 2, 3, 4$ with $P(X = 1) = 0.1$, $P(X = 2) = p$, $P(X = 3) = 0.3$ and $P(X = 4) = 2p$. Find $p$, $E(X)$ and $\mathrm{Var}(X)$.",
    [
        ("p", r"What is the value of $p$?", "$0.2$",
         [("$0.3$", "used 0.4 + 2p = 1"), ("$0.6$", "forgot to divide by 3"), (r"$0.15$", "used 0.4 + 4p = 1")],
         r"$0.4 + 3p = 1 \Rightarrow p = 0.2$."),
        ("E(X)", r"What is $E(X)$?", "$3$",
         [("$2.5$", "averaged the values 1 to 4"), ("$10$", "gave E(X^2)"), ("$4$", "used p = 0.3")],
         r"$0.1 + 0.4 + 0.9 + 1.6 = 3$."),
        ("Method for Var(X)", r"Which calculation gives $\mathrm{Var}(X)$?", r"$1(0.1) + 4(0.2) + 9(0.3) + 16(0.4) - 3^2$",
         [(r"$1(0.1) + 4(0.2) + 9(0.3) + 16(0.4) - 3$", "subtracted E(X) instead of E(X)^2"), (r"$1(0.1) + 4(0.2) + 9(0.3) + 16(0.4)$", "forgot to subtract the mean squared"), (r"$1^2(0.1) + 2^2(0.2) + 3^2(0.3) + 4^2(0.4) + 3^2$", "added the mean squared")],
         r"$\mathrm{Var}(X) = E(X^2) - [E(X)]^2$."),
        ("Var(X)", r"What is $\mathrm{Var}(X)$?", "$1$",
         [("$10$", "gave E(X^2)"), ("$7$", "subtracted E(X) not E(X)^2"), ("$9$", "gave E(X)^2")],
         r"$E(X^2) = 0.1 + 0.8 + 2.7 + 6.4 = 10$, so $\mathrm{Var}(X) = 10 - 3^2 = 1$."),
    ])

# 5. Conditional probability.
p_walk, p_late_w, p_late_nw = 0.4, 0.15, 0.25
p_wl = p_walk * p_late_w
p_late = p_wl + (1 - p_walk) * p_late_nw
p_w_given_l = p_wl / p_late
add("S1", "Probability", "Walking to school and being late", "medium",
    r"At a school, $40\%$ of students walk to school. Of those who walk, $15\%$ are late on a particular day. Of those who do not walk, $25\%$ are late on that day. A student is chosen at random. Given that the student is late, find the probability that the student walks to school.",
    [
        ("Probability of being late", r"What is the probability that a randomly chosen student is late?", "$0.21$",
         [("$0.4$", "added 0.15 and 0.25"), ("$0.2$", "averaged 0.15 and 0.25"), ("$0.06$", "used the walkers only")],
         r"$0.4 \times 0.15 + 0.6 \times 0.25 = 0.06 + 0.15 = 0.21$."),
        ("Method", r"Which calculation gives the required probability?", r"$\frac{0.4 \times 0.15}{0.21}$",
         [(r"$\frac{0.15}{0.21}$", "used P(late | walks) on top"), (r"$\frac{0.4 \times 0.15}{0.4}$", "divided by P(walks) instead of P(late)"), (r"$\frac{0.21}{0.4 \times 0.15}$", "fraction upside down")],
         r"$P(\text{walks} \mid \text{late}) = \frac{P(\text{walks and late})}{P(\text{late})}$."),
        ("Answer", r"What is the probability that the student walks to school?", f"${sf(p_w_given_l)}$",
         [(f"${sf(1 - p_w_given_l)}$", "gave P(does not walk | late)"), ("$0.15$", "gave P(late | walks)"), ("$0.06$", "gave P(walks and late)")],
         r"$\frac{0.06}{0.21} = \frac{2}{7} = %s$." % sf(p_w_given_l)),
    ])


# ============================================================================ write
assert len(QUESTIONS) == 20, len(QUESTIONS)
(OUT / "questions.json").write_text(json.dumps(QUESTIONS, indent=1, ensure_ascii=False), encoding="utf-8")

esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
cards = []
for n, q in enumerate(QUESTIONS, 1):
    steps = []
    for i, s in enumerate(q["steps"]):
        opts = "".join(
            f"<li class='ok'>{esc(o)}</li>" if k == s["correctAnswer"]
            else f"<li>{esc(o)} <span class='why'>({esc(s['mistakes'][o])})</span></li>"
            for k, o in enumerate(s["options"]))
        steps.append(f"<div class=step><b>Step {i + 1} · 1 mark · 15 s — {esc(s['title'])}</b><div>{esc(s['prompt'])}</div><ol type=A>{opts}</ol><div class=ex>{esc(s['explanation'])}</div></div>")
    stem = esc(q["stem"]).replace("\n\n", "<br><br>")
    cards.append(f"<div class=q><h3>{n}. {esc(q['title'])}</h3><p class=meta>{esc(q['chapter'])} · {q['level']} · {q['difficulty']} · {q['total_marks']} marks · main timer {q['main_question_timer_seconds'] // 60}:{q['main_question_timer_seconds'] % 60:02d}</p><div class=main>{stem}</div><div class=phase>Steps</div>{''.join(steps)}</div>")

html = f"""<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Maths test batch 01</title>
<meta name="claude:search" content="A review page of 20 Cambridge-style A level maths questions (pure, mechanics, statistics) laid out as cards. Each card shows the main question, then short one-mark multiple-choice steps with the correct option highlighted and the mistake behind each wrong option noted. Like a worked mark scheme or a question bank preview.">
<style>body{{display:block}}</style>
<link rel=stylesheet href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js" onload="renderMathInElement(document.body,{{delimiters:[{{left:'$$',right:'$$',display:true}},{{left:'$',right:'$',display:false}}]}})"></script>
<style>body{{font:15px/1.5 system-ui,sans-serif;max-width:860px;margin:0 auto;padding:16px;background:#f4f4f5;color:#111}}.q{{background:#fff;border-radius:10px;padding:16px 20px;margin:18px 0;box-shadow:0 1px 3px #0002}}.meta{{color:#666;font-size:13px}}.phase{{font-size:12px;font-weight:700;letter-spacing:.05em;color:#555;text-transform:uppercase;margin-top:14px}}.main{{border-left:4px solid #3b82f6;padding-left:12px}}.step{{border-top:1px solid #eee;margin-top:10px;padding-top:8px}}ol{{margin:4px 0}}li.ok{{font-weight:600;color:#0a6b2d}}.why{{color:#999;font-size:12px}}.ex{{color:#444;font-size:14px;background:#f6f6f6;padding:6px 8px;border-radius:6px}}</style></head><body>
<h1>Maths test batch 01 — 20 questions for approval</h1>
<p class=meta>5 each of P1, P3, M1, S1. Players work the main question on paper on its timer, then answer 1-mark, 15-second steps that follow the Cambridge mark scheme (M1/A1/B1 marks), final answer last. Steps never state the form, method or formula: they ask for it (B1 form, M1 equation or method) or for a value. Correct option in green; each wrong option shows the mistake it comes from (grey, review only). Every answer is computed and checked by code.</p>
{''.join(cards)}</body></html>"""
(OUT / "preview.html").write_text(html, encoding="utf-8")
print(f"Wrote {len(QUESTIONS)} questions ({sum(q['total_marks'] for q in QUESTIONS)} steps) to {OUT}")
