"""Pure Mathematics 3 templates (Cambridge 9709). See lib.py for the helpers."""
import cmath

from lib import *

AL, LG, TR, DI, IN, NM, VE, DE, CN = (
    "P3: Algebra", "P3: Logarithmic and exponential functions", "P3: Trigonometry", "P3: Differentiation",
    "P3: Integration", "P3: Numerical solution of equations", "P3: Vectors", "P3: Differential equations", "P3: Complex numbers")
e_ = sp.exp


# ------------------------------------------------------------------ Algebra
@q(AL, "Equation with two moduli", "easy", 36)
def _():
    A, B, C, D = r(2, 5), nz(-9, 9), r(1, 4), nz(-9, 9)
    need(A > C)
    x1, x2 = Q(D - B, A - C), Q(-D - B, A + C)
    need(x1 != x2 and x1.q <= 3 and x2.q <= 7 and x1 and x2)
    L, R_ = A * x + B, C * x + D
    ok(all(abs(L.subs(x, v)) == abs(R_.subs(x, v)) for v in (x1, x2)))
    lo, hi = sorted([x1, x2])
    qd = sp.expand(L**2 - R_**2)
    return T(r"Solve the equation $|<L>| = |<R_>|$."), [
        S("Without the modulus signs", "Which quadratic equation is equivalent?", f"${tex(qd)} = 0$", [f"${tex(v)} = 0$" for v in (sp.expand(L**2 + R_**2), sp.expand(qd + 2 * D * D), sp.expand((A * A - C * C) * x**2 + B * B - D * D), sp.expand(qd - 4 * A * B * x))], "Square both sides and collect the terms on one side."),
        S("Solutions", "What are the solutions?", pair(lo, hi), [pair(*sorted([-lo, -hi])), T("$<x1>$ only"), pair(*sorted([x1, -x2])), pair(*sorted([-x1, x2]))], T(r"$<L> = <R_>$ gives $x = <x1>$, and $<L> = -(<R_>)$ gives $x = <x2>$."))]


@q(AL, "Modulus inequality", "medium", 36)
def _():
    A, B, C = r(2, 4), nz(-9, 9), 1
    D = nz(-9, 9)
    x1, x2 = Q(D - B, A - C), Q(-D - B, A + C)
    need(x1 != x2 and x1.q == 1 and x2.q <= 5 and x1 and x2)
    L, R_ = A * x + B, x + D
    lo, hi = sorted([x1, x2])
    gap = lambda v: abs(L.subs(x, v)) - abs(R_.subs(x, v))
    ok(gap((lo + hi) / 2) < 0 < gap(lo - 1) and gap(hi + 1) > 0 and gap(lo) == 0 == gap(hi))
    return T(r"Solve the inequality $|<L>| < |<R_>|$."), [
        S("Critical values", "What are the critical values of $x$?", pair(lo, hi), [pair(*sorted([-lo, -hi])), pair(*sorted([x1, -x2])), pair(*sorted([-x1, x2])), pair(lo, hi + 1)], T(r"Solving $<L> = <R_>$ and $<L> = -(<R_>)$ gives $<x1>$ and $<x2>$.")),
        S("Solution", "What is the solution of the inequality?", T("$<lo> < x < <hi>$"), [T("$x < <lo>$ or $x > <hi>$"), T("$x < <hi>$"), T("$x > <lo>$")], "Testing a value between the critical values shows that the inequality is true there.")]


@q(AL, "Two unknowns from factor and remainder", "medium", 36)
def _():
    a_, b_, A, p, s = nz(-7, 7), nz(-9, 9), r(1, 3), c(1, 2, -1, -2), c(1, 2, -1, -2, 3)
    need(p != s and p + s)
    C = -(A * p**3 + a_ * p**2 + b_ * p)
    need(C != 0)
    P = A * x**3 + a_ * x**2 + b_ * x + C
    rem = P.subs(x, s)
    need(rem != 0)
    aa, bb = sp.symbols("a b")
    Pu = A * x**3 + aa * x**2 + bb * x + C
    sol = sp.solve([Pu.subs(x, p), Pu.subs(x, s) - rem], [aa, bb])
    ok(sol == {aa: a_, bb: b_})
    f1, f2, Cs, A_ = tex(x - p), tex(x - s), sg(C), "" if A == 1 else A
    quo = sp.quo(P, x - p, x)
    lin = lambda v, w: rf"${tex(v**2 * aa + v * bb)} = {tex(w)}$"
    return T(r"The polynomial $<A_>x^3 + ax^2 + bx <Cs>$ is denoted by $p(x)$. It is given that $(<f1>)$ is a factor of $p(x)$ and that the remainder when $p(x)$ is divided by $(<f2>)$ is $<rem>$. Find the values of $a$ and $b$."), [
        S("Using the factor", "Which equation follows from the factor?", lin(p, -(A * p**3 + C)), [lin(-p, A * p**3 - C), lin(p, A * p**3 + C), lin(p, rem - A * p**3 - C)], T(r"$p(<p>) = 0$.")),
        S("Value of a", "What is the value of $a$?", a_, [-a_, b_, a_ + 1, a_ - 2], T(r"The remainder gives $p(<s>) = <rem>$. Solving the two equations together gives $a = <a_>$.")),
        S("Value of b", "What is the value of $b$?", b_, [-b_, a_, b_ + 1, b_ - 2], T(r"Substituting $a = <a_>$ gives $b = <b_>$."))]


@q(AL, "Partial fractions", "easy", 36)
def _():
    P_, R_, p, s = nz(-5, 6), nz(-5, 6), nz(-5, 5), nz(-5, 5)
    need(p != s and P_ + R_ != 0)
    num = sp.expand(P_ * (x - s) + R_ * (x - p))
    d1, d2 = x - p, x - s
    v = Q(17, 2)
    ok((num / (d1 * d2)).subs(x, v) == (P_ / d1 + R_ / d2).subs(x, v))
    fr = lambda i, j: f"${tex(i / d1)} {'+' if j > 0 else '-'} {tex(abs(j) / d2)}$"
    return T(r"Express $\frac{<num>}{(<d1>)(<d2>)}$ in the form $\frac{A}{<d1>} + \frac{B}{<d2>}$."), [
        S("Value of A", "What is the value of $A$?", P_, [R_, -P_, P_ * (p - s), P_ + R_], T(r"Put $x = <p>$ in $<num> = A(<d2>) + B(<d1>)$.")),
        S("Value of B", "What is the value of $B$?", R_, [P_, -R_, R_ * (s - p), P_ + R_], T(r"Put $x = <s>$ in the same identity.")),
        S("Partial fractions", "Which expression is correct?", fr(P_, R_), [fr(R_, P_), fr(-P_, -R_), fr(P_, -R_), fr(-P_, R_)], T(r"$A = <P_>$ and $B = <R_>$."))]


@q(AL, "Binomial expansion with a fractional power", "medium", 36)
def _():
    N, B = c(Q(1, 2), Q(-1, 2), Q(1, 3), Q(-1, 3), sp.Integer(-1), sp.Integer(-2), sp.Integer(-3)), c(2, 3, 4, 6, -2, -3, -4, -6)
    c1, c2 = N * B, N * (N - 1) / 2 * B * B
    h = 1e-4
    F_ = lambda v: (1 + B * v) ** float(N)
    ok(near((F_(h) - F_(-h)) / (2 * h), c1, 1e-3) and near((F_(h) - 2 + F_(-h)) / (h * h) / 2, c2, 1e-3))
    f3 = lambda i, j: f"$1 {sg(i, 'x')} {sg(j, 'x^2')}$"
    ee = f"1 {sg(B, 'x')}"
    rad = Q(1, abs(B))
    return T(r"Expand $(<ee>)^{<N>}$ in ascending powers of $x$, up to and including the term in $x^2$, and state the set of values of $x$ for which the expansion is valid."), [
        S("Term in x", "What is the coefficient of $x$?", c1, [N, -c1, B, c1 * 2], T(r"$<N> \times (<B>) = <c1>$.")),
        S("Term in x squared", "What is the coefficient of $x^2$?", c2, [2 * c2, c2 / B, -c2, N * (N - 1) / 2, N * (N + 1) / 2 * B * B], T(r"Half of $n(n - 1)$, times $(<B>)^2$, gives $<c2>$.")),
        S("Valid values", "For which values of $x$ is the expansion valid?", T(r"$|x| < <rad>$"), [r"$|x| < 1$", T(r"$|x| < <i>$", i=abs(B)), T(r"$|x| > <rad>$"), T(r"$|x| \leq <rad>$")], T(r"The size of $<Bx>$ must be less than $1$.", Bx=B * x))]


# ------------------------------------------------------------------ Logs and exponentials
@q(LG, "Quadratic in e to the x", "easy", 36)
def _():
    p, s = r(2, 9), r(1, 8)
    A, B = p - s, p * s
    need(A != 0)
    ok(near(math.exp(2 * math.log(p)) - A * p, B))
    lin = tex(-A * e_(x)) if A < 0 else "- " + tex(A * e_(x))
    lin = "+ " + lin if A < 0 else lin
    ue = lambda v: f"${tex(v)} = 0$"
    return T(r"Solve the equation $e^{2x} <lin> - <B> = 0$, giving the answer in exact form."), [
        S("Substitution", "With $u = e^x$, which equation is satisfied by $u$?", ue(u**2 - A * u - B), [ue(u**2 + A * u - B), ue(u**2 - A * u + B), ue(2 * u - A * u - B) if A != 2 else ue(2 * u - B), ue(u**2 + A * u + B)], "$e^{2x} = u^2$."),
        S("Usable value", "Which value of $u$ gives a solution?", p, [-s, s, -p, p * s], T(r"$u = <p>$ or $u = <m>$, and $e^x$ cannot be negative.", m=-s)),
        S("Solution", "What is the exact solution?", ln(p), [ln(s) if s > 1 else ln(p + 1), e_(p), 1 / ln(p), -ln(p)], T(r"$e^x = <p>$, so $x = \ln <p>$."))]


@q(LG, "Equation with different bases", "medium", 36)
def _():
    A, B, m, p = r(2, 9), r(2, 9), r(1, 3), r(1, 4)
    need(A != B and abs(m * math.log(A) - math.log(B)) > 0.2)
    # A^(m x) = B^(x + p)
    v = p * math.log(B) / (m * math.log(A) - math.log(B))
    ok(near(m * v * math.log(A), (v + p) * math.log(B)))
    mx = tex(m * x)
    LA, LB = rf"\ln {A}", rf"\ln {B}"
    row = lambda i, j: f"${i} = {j}$"
    return T(r"Solve the equation $<A>^{<mx>} = <B>^{x + <p>}$, giving the answer correct to 3 significant figures."), [
        S("Taking logarithms", "Which equation is correct?", row(f"{mx} {LA}", f"(x + {p}) {LB}"), [row(f"{mx} {LB}", f"(x + {p}) {LA}"), row(f"{mx} + {LA}", f"x + {p} + {LB}"), row(f"{mx} {LA}", f"x + {p} {LB}")], "The power comes down in front of the logarithm on each side."),
        S("Solution", "What is the value of $x$?", U(v), [U(-v), U(p * math.log(B) / (m * math.log(A) + math.log(B))), U(p * math.log(A) / (m * math.log(A) - math.log(B))), U(1 / v)], T(r"$x(<m>\ln <A> - \ln <B>) = <p>\ln <B>$, so $x = <v>$."))]


@q(LG, "Equation with two logarithms", "medium", 36)
def _():
    p, s = r(1, 9), r(1, 8)
    A, B = s - p, p * s      # x(x + A) = B has roots p and -s
    need(A != 0 and B > 1)
    ok(near(math.log(p) + math.log(p + A), math.log(B)))
    f = x**2 + A * x - B
    xe = lambda v: f"${tex(v)} = 0$"
    return T(r"Solve the equation $\ln x + \ln(<i>) = \ln <B>$.", i=x + A), [
        S("Equation without logarithms", "Which quadratic equation follows?", xe(f), [xe(x**2 + A * x + B), xe(x**2 - A * x - B), xe(x**2 + A * x - sp.Integer(1) * B * B) if B > 1 else "", xe(2 * x + A - B) if A != B else ""], T(r"The sum of logarithms is the logarithm of a product: $x(<i>) = <B>$.", i=x + A)),
        S("Solution", "What is the solution of the equation?", T("$x = <p>$ only"), [T("$x = <p>$ or $x = <m>$", m=-s), T("$x = <m>$ only", m=-s), T("$x = <s>$ only") if s != p else "", T("$x = <w>$ only", w=p + s)], T(r"The roots are $<p>$ and $<m>$, but $\ln x$ needs $x > 0$.", m=-s))]


@q(LG, "Straight line form of a power law", "medium", 36)
def _():
    A, N = r(2, 9), c(Q(1, 2), Q(3, 2), sp.Integer(2), sp.Integer(3), Q(5, 2), Q(-1, 2), sp.Integer(-2), Q(-3, 2))
    X1, X2 = r(0, 2), r(3, 6)
    la = math.log(A)
    Y1, Y2 = la + float(N) * X1, la + float(N) * X2
    y1, y2 = f"{Y1:.3f}", f"{Y2:.3f}"
    gr = (float(y2) - float(y1)) / (X2 - X1)
    need(abs(gr - float(N)) < 5e-3 and X1 > 0)
    Av = math.exp(float(y1) - gr * X1)
    need(sf(Av) == str(A) + ".00" or abs(Av - A) < 0.01)
    ok(near(Y1, math.log(A * math.exp(X1) ** float(N))))
    return T(r"The variables $x$ and $y$ satisfy $y = Ax^n$, where $A$ and $n$ are constants. The graph of $\ln y$ against $\ln x$ is a straight line passing through $(<X1>, <y1>)$ and $(<X2>, <y2>)$. Find the values of $n$ and $A$, with $A$ correct to the nearest whole number."), [
        S("Equation of the line", r"Which equation is correct?", r"$\ln y = \ln A + n \ln x$", [r"$\ln y = A + n \ln x$", r"$\ln y = n \ln A + \ln x$", r"$\ln y = n \ln(Ax)$"], r"Take logarithms of both sides of $y = Ax^n$."),
        S("Value of n", "What is the value of $n$?", N, [1 / N if abs(N) != 1 else N + 1, -N, N + 1, N / 3], T(r"The gradient is $(<y2> - (<y1>)) \div (<X2> - <X1>)$, which is $<N>$.")),
        S("Value of A", "What is the value of $A$?", A, [U(la), A + 1, A * 2, A + 3], T(r"The intercept is $\ln A = <la>$, so $A = <A>$."))]


# ------------------------------------------------------------------ Trigonometry
@q(TR, "R cos form and greatest value", "easy", 36)
def _():
    A, B, K = r(1, 9), r(1, 9), r(0, 5)
    need(A != B)
    R2 = A * A + B * B
    R_, al = sqrt(R2), math.degrees(math.atan(B / A))
    ok(near(max(A * dcos(i / 20) + B * dsin(i / 20) for i in range(7200)), R_, 1e-5))
    a1, A_, B_ = D1(al), "" if A == 1 else A, "" if B == 1 else B
    d = lambda v: rf"${D1(v)}^\circ$"
    return T(r"Express $<A_>\cos\theta + <B_>\sin\theta$ in the form $R\cos(\theta - \alpha)$, where $R > 0$ and $0^\circ < \alpha < 90^\circ$. Hence find the greatest value of $<A_>\cos\theta + <B_>\sin\theta$ and the smallest positive value of $\theta$ at which it occurs."), [
        S("Value of R", "What is the exact value of $R$?", R_, [A + B, R2, sqrt(abs(A * A - B * B)), sqrt(A + B)], T(r"$R^2 = <A>^2 + <B>^2 = <R2>$.")),
        S("Value of alpha", r"What is the value of $\alpha$?", d(al), [d(90 - al), d(math.degrees(math.asin(min(A, B) / max(A, B)))), d(180 - al), d(al + 5)], T(r"$\tan\alpha = \frac{<B>}{<A>}$, so $\alpha = <a1>^\circ$.")),
        S("Greatest value", r"What is the greatest value, and where does it occur?", T(r"$<R_>$ at $\theta = <a1>^\circ$"), [T(r"$<R_>$ at $\theta = <i>^\circ$", i=D1(180 + al)), T(r"$<i>$ at $\theta = <a1>^\circ$", i=A + B), T(r"$<R_>$ at $\theta = <i>^\circ$", i=D1(90 + al))], T(r"The cosine is greatest, equal to $1$, when $\theta = \alpha$."))]


@q(TR, "Solving with the R sin form", "hard", 36)
def _():
    A, B, C = r(2, 9), r(1, 9), r(1, 9)
    R_ = math.hypot(A, B)
    need(0.15 < C / R_ < 0.95 and A != B)
    al, be = math.degrees(math.atan(B / A)), math.degrees(math.asin(C / R_))
    sol = sorted(w for w in (be - al, 180 - be - al, 360 + be - al, 540 - be - al) if 0 < w < 360)
    need(len(sol) == 2 and min(sol) > 0.3)
    chk = roots_deg(lambda v: A * dsin(v) + B * dcos(v) - C)
    ok(len(chk) == 2 and all(near(i, j, 1e-5) for i, j in zip(chk, sol)))
    B_, a1, b1, R2 = "" if B == 1 else B, D1(al), D1(be), A * A + B * B
    Rx = sqrt(R2)
    f = lambda R__, w: rf"${tex(R__)}\sin(\theta + {D1(w)}^\circ)$"
    sh = [w + 2 * al for w in sol]
    return T(r"Solve the equation $<A>\sin\theta + <B_>\cos\theta = <C>$ for $0^\circ < \theta < 360^\circ$."), [
        S("Single sine", r"Which expression equals the left-hand side?", f(Rx, al), [f(Rx, 90 - al), f(sp.Integer(A + B), al), rf"${tex(Rx)}\sin(\theta - {a1}^\circ)$"], T(r"$R^2 = <A>^2 + <B>^2 = <R2>$ and $\tan\alpha = \frac{<B>}{<A>}$.")),
        S("Related angle", T(r"What is the acute angle whose sine is $<C> \div <Rx>$?"), rf"${b1}^\circ$", [rf"${D1(90 - be)}^\circ$", rf"${D1(be / 2)}^\circ$", rf"${a1}^\circ$", rf"${D1(be + 10)}^\circ$"], T(r"$\sin^{-1}$ of $<C> \div <Rx>$ is $<b1>^\circ$.")),
        S("Solutions", "What are the solutions?", degs(*sol), [degs(*sh), degs(be, 180 - be), degs(sol[0], 360 - sol[0]), degs(*[w + 10 for w in sol])], T(r"$\theta + <a1>^\circ$ can be $<b1>^\circ$, $180^\circ - <b1>^\circ$ or $360^\circ + <b1>^\circ$; keep the two that give $\theta$ in range."))]


@q(TR, "Equation in sec and tan", "medium", 36)
def _():
    p, s, A = nz(-5, 5), nz(-5, 5), r(1, 3)
    need(p != s and abs(p) != abs(s))
    # A(T - p)(T - s) = A T^2 - A(p+s) T + A p s  ; A sec^2 - A(p+s) tan + (Aps - A) = 0
    b_, c_ = -A * (p + s), A * p * s - A
    need(b_ and c_)
    lo, hi = sorted([p, s])
    angs = sorted(math.degrees(math.atan(v)) % 180 for v in (p, s))
    chk = roots_deg(lambda v: A + b_ * dsin(v) * dcos(v) + c_ * dcos(v) ** 2, 0, 180)
    ok(len(chk) == 2 and all(near(i, j, 1e-5) for i, j in zip(chk, angs)))
    A_, bt, ct = "" if A == 1 else A, sg(b_, r"\tan\theta"), sg(c_)
    eq = lambda i, j: rf"${A_}\tan^2\theta {sg(i, chr(92) + 'tan' + chr(92) + 'theta')} {sg(j)} = 0$" if i and j else ""
    return T(r"Solve the equation $<A_>\sec^2\theta <bt> <ct> = 0$ for $0^\circ < \theta < 180^\circ$."), [
        S("Equation in tan", r"Which equation in $\tan\theta$ is equivalent?", eq(b_, A * p * s), [eq(b_, c_), eq(b_, c_ - A), eq(-b_, A * p * s), eq(-b_, c_)], r"$\sec^2\theta = 1 + \tan^2\theta$."),
        S("Values of tan", r"What are the values of $\tan\theta$?", pair(lo, hi), [pair(-hi, -lo), pair(lo, -hi), pair(-lo, hi)], "Factorise the quadratic."),
        S("Solutions", "What are the solutions?", degs(*angs), [degs(*sorted((180 - i) % 180 for i in angs)), degs(*sorted(math.degrees(math.atan(abs(v))) for v in (p, s))), degs(angs[0], 180 - angs[0])], "Add $180^\\circ$ to any negative angle from the calculator to bring it into range.")]


@q(TR, "Equation in cos 2x and sin x", "medium", 36)
def _():
    # cos2x + b sin x + c = 0 -> 2S^2 - bS - (1+c) = 0 = (2S - p)(S - o), p = +-1 or (2S-p) with |p|<2
    p, o, k_ = c(1, -1), c(2, 3, 4, -2, -3, -4), r(1, 4)
    b_, c_ = 2 * o + p, -p * o - 1
    need(c_ != 0)
    s1 = [30, 150] if p == 1 else [210, 330]
    chk = roots_deg(lambda v: dcos(2 * v) + b_ * dsin(v) + c_)
    ok(len(chk) == 2 and all(near(i, j, 1e-5) for i, j in zip(chk, s1)))
    K = lambda v: v * k_
    lead = "" if k_ == 1 else k_
    bt, ct = sg(K(b_), r"\sin\theta"), sg(K(c_))
    eq = lambda i, j: rf"$2\sin^2\theta {sg(i, chr(92) + 'sin' + chr(92) + 'theta')} {sg(j)} = 0$" if i and j else ""
    root = Q(p, 2)
    other = {1: [210, 330], -1: [30, 150]}[p]
    d = lambda v: rf"${v[0]}^\circ$ and ${v[1]}^\circ$"
    return T(r"Solve the equation $<lead>\cos 2\theta <bt> <ct> = 0$ for $0^\circ \leq \theta \leq 360^\circ$."), [
        S("Equation in sine", r"Which equation in $\sin\theta$ is equivalent?", eq(-b_, p * o), [eq(b_, p * o), eq(-b_, c_), eq(-b_, -p * o), eq(b_, c_)], r"$\cos 2\theta = 1 - 2\sin^2\theta$."),
        S("Usable value", r"Which value of $\sin\theta$ gives solutions?", root, [o, -root, root / 2], T(r"The quadratic gives $\sin\theta = <root>$ or $\sin\theta = <o>$, and the second is impossible.")),
        S("Solutions", "What are the solutions?", d(s1), [d(other), d([s1[0], 360 - s1[0]]), d([60, 300]), d([60, 120])], T(r"$\sin\theta = <root>$ at these two angles in the interval."))]


@q(TR, "Tangent of a sum", "easy", 36)
def _():
    p, s = Q(r(1, 5), r(1, 5)), Q(r(1, 5), r(1, 5))
    need(p != s and p * s != 1 and p.q + s.q > 2)
    v, w = (p + s) / (1 - p * s), (p - s) / (1 + p * s)
    ok(near(math.tan(math.atan(p) + math.atan(s)), v) and near(math.tan(math.atan(p) - math.atan(s)), w))
    return T(r"The angles $A$ and $B$ are such that $\tan A = <p>$ and $\tan B = <s>$. Find the exact values of $\tan(A + B)$ and $\tan(A - B)$."), [
        S("Sum", r"What is the value of $\tan(A + B)$?", v, [(p + s) / (1 + p * s), p + s, -v, (p - s) / (1 - p * s)], T(r"The top is $<p> + <s>$ and the bottom is $1 - <p> \times <s>$.")),
        S("Difference", r"What is the value of $\tan(A - B)$?", w, [(p - s) / (1 - p * s), p - s, -w, (p + s) / (1 + p * s)], T(r"The top is $<p> - <s>$ and the bottom is $1 + <p> \times <s>$."))]


# ------------------------------------------------------------------ Differentiation
@q(DI, "Stationary point of a product", "easy", 36)
def _():
    A, N, K = r(1, 5), r(1, 3), r(1, 6)
    f = K * x**N * e_(-A * x)
    d = sp.factor(sp.diff(f, x))
    X = Q(N, A)
    Y = f.subs(x, X)
    ok(abs(slope(f, X)) < 1e-5 and near(d.subs(x, 0.7), slope(f, 0.7), 1e-4))
    g1, g2 = N * K * x ** (N - 1) * e_(-A * x), A * K * x**N * e_(-A * x)
    form = lambda i, j: f"${tex(i)} {j}$"
    dd = lambda i, sgn, j: f"${tex(i)} {sgn} {tex(j)}$"
    return T(r"A curve has equation $y = <f>$ for $x > 0$. Find the exact coordinates of its stationary point."), [
        S("Derivative", r"What is $\frac{dy}{dx}$?", dd(g1, "-", g2), [dd(g1, "+", g2), dd(g1, "-", g2 / A) if A > 1 else dd(g2, "-", g1), f"${tex(-A * N * K * x**(N-1) * e_(-A*x))}$"], "Use the product rule."),
        S("x-coordinate", "What is the $x$-coordinate of the stationary point?", X, [1 / X if X != 1 else 2, -X, X + 1, sp.Integer(N * A)], T(r"$<N> - <A>x = 0$, so $x = <X>$.")),
        S("y-coordinate", "What is the exact $y$-coordinate?", Y, [K * X**N, Y * e_(2 * N), K * e_(-N), Y * 2], T(r"Substituting $x = <X>$ gives $<Y>$."))]


@q(DI, "Gradient from the quotient rule", "easy", 36)
def _():
    A, B, C, D, X = r(1, 5), nz(-6, 6), r(1, 4), nz(-5, 6), r(0, 3)
    den = C * X + D
    top = A * D - B * C
    need(den != 0 and top != 0)
    f = (A * x + B) / (C * x + D)
    m = Q(top, den**2)
    ok(near(slope(f, X), m, 1e-4))
    nu, de = A * x + B, C * x + D
    dr = lambda i: f"${tex(i / de**2)}$"
    Cs = A * D + B * C
    return T(r"A curve has equation $y = \frac{<nu>}{<de>}$. Find the gradient of the curve at the point where $x = <X>$."), [
        S("Derivative", r"What is $\frac{dy}{dx}$, simplified?", dr(sp.Integer(top)), [dr(sp.Integer(-top)), dr(sp.Integer(Cs)), f"${tex(top / de)}$", dr(top * x)], T(r"The top is $<A>(<de>) - <C>(<nu>)$, which simplifies to $<top>$.")),
        S("Gradient", T("What is the gradient at $x = <X>$?"), m, [-m, Q(top, den), f.subs(x, X), Q(Cs, den**2), m + 1], T(r"The bottom is $(<den>)^2$, so the gradient is $<m>$."))]


@q(DI, "Gradient from parametric equations", "medium", 36)
def _():
    A, B, C, D, t0 = r(1, 4), nz(-5, 5), r(1, 3), nz(-6, 6), r(1, 3)
    X, Y = A * t**2 + B * t, C * t**3 + D * t
    dx, dy = sp.diff(X, t), sp.diff(Y, t)
    need(dx.subs(t, t0) != 0 and dy.subs(t, t0) != 0)
    m = dy.subs(t, t0) / dx.subs(t, t0)
    h = Q(1, 10**5)
    ok(near((Y.subs(t, t0 + h) - Y.subs(t, t0 - h)) / (X.subs(t, t0 + h) - X.subs(t, t0 - h)), m, 1e-4))
    px, py = X.subs(t, t0), Y.subs(t, t0)
    fr = lambda i, j: rf"$\frac{{{tex(i)}}}{{{tex(j)}}}$"
    return T(r"The parametric equations of a curve are $x = <X>$, $y = <Y>$. Find the gradient of the curve, and the equation of the tangent, at the point where $t = <t0>$."), [
        S("Derivative", r"What is $\frac{dy}{dx}$ in terms of $t$?", fr(dy, dx), [fr(dx, dy), fr(dy, X), fr(Y, X)], T(r"$\frac{dy}{dt} = <dy>$ is divided by $\frac{dx}{dt} = <dx>$.")),
        S("Gradient", T("What is the gradient at $t = <t0>$?"), m, [1 / m, -m, dy.subs(t, t0), m + 1], T(r"Substituting $t = <t0>$ gives $<m>$.")),
        S("Tangent", "What is the equation of the tangent?", yeq(m * (x - px) + py), [yeq((x - px) / m + py), yeq(m * (x - t0) + py), yeq(m * (x - py) + px), yeq(m * (x + px) + py)], T(r"The point is $(<px>, <py>)$."))]


@q(DI, "Gradient of an implicit curve", "medium", 36)
def _():
    A, B, C, X, Y = r(1, 3), nz(-4, 4), r(1, 3), nz(-3, 3), nz(-3, 3)
    K = A * X * X + B * X * Y + C * Y * Y
    nt, dt = -(2 * A * X + B * Y), B * X + 2 * C * Y
    need(dt != 0 and nt != 0 and K != 0 and B * B != 4 * A * C)
    m = Q(nt, dt)
    yy = sp.Symbol("y")
    G_ = lambda i, j: A * i * i + B * i * j + C * j * j - K
    h = 1e-5
    ok(abs(G_(X + h, Y + h * float(m))) < 1e-7)
    n_, d_ = 2 * A * x + B * yy, B * x + 2 * C * yy
    lhs = tex(A * x**2 + B * x * yy + C * yy**2)
    cr = f"{tex(A * x**2)} {sg(B, 'xy')} + {tex(C * yy**2)}"
    fr = lambda s_, i, j: rf"${s_}\frac{{{tex(i)}}}{{{tex(j)}}}$"
    return T(r"A curve has equation $<cr> = <K>$. Find the gradient of the curve at the point $(<X>, <Y>)$."), [
        S("Product term", T(r"What is the derivative of $<i>$ with respect to $x$?", i=tex(B * x * yy)), T(r"$<i> <j>\frac{dy}{dx}$", i=tex(B * yy), j=sg(B, "x")), [T(r"$<i>\frac{dy}{dx}$", i=tex(B * x)), T(r"$<i>\frac{dy}{dx}$", i=tex(B * yy)), T(r"$<i> <j>\frac{dy}{dx}$", i=tex(B * x), j=sg(B, "y")), T(r"$<i> <j>\frac{dy}{dx}$", i=tex(B * yy), j=sg(-B, "x"))], "Use the product rule, treating $y$ as a function of $x$."),
        S("Derivative", r"What is $\frac{dy}{dx}$?", fr("-", n_, d_), [fr("", n_, d_), fr("-", d_, n_), fr("-", 2 * A * x, 2 * C * yy)], "Differentiate every term, then collect the terms in $\\frac{dy}{dx}$."),
        S("Gradient", T("What is the gradient at $(<X>, <Y>)$?"), m, [-m, 1 / m, Q(A * X, -C * Y), m + 1], T(r"Substituting the coordinates gives $<m>$."))]


@q(DI, "Tangent to a logarithmic curve", "medium", 36)
def _():
    A, X, K = r(2, 6), r(1, 4), r(1, 5)
    B = 1 - A * X
    need(B != 0)
    inn = A * x + B
    f = K * ln(inn)
    m = sp.Integer(K * A)
    ok(near(slope(f, X), m, 1e-4) and f.subs(x, X) == 0)
    K_, ii = "" if K == 1 else K, tex(inn)
    P_ = m * X
    ar = Q(P_ * X, 2)
    return T(r"The curve $y = <K_>\ln(<ii>)$ crosses the $x$-axis at the point $P$. Find the equation of the tangent to the curve at $P$."), [
        S("Coordinates of P", "What is the $x$-coordinate of $P$?", X, [Q(-B, A), X + 1, -X, X * A], T(r"$\ln(<ii>) = 0$ when $<ii> = 1$, so $x = <X>$.")),
        S("Derivative", r"What is $\frac{dy}{dx}$?", K * A / inn, [K / inn, 1 / inn if K > 1 else 2 / inn, K * A * ln(inn), K * A * inn], T(r"Multiply by the derivative of the bracket, $<A>$, and divide by the bracket.")),
        S("Tangent", "What is the equation of the tangent?", yeq(m * (x - X)), [yeq(m * x), yeq(K * (x - X)), yeq(m * (x + X)), yeq(-(x - X) / m)], T(r"The gradient at $P$ is $<m>$ and $P$ is $(<X>, 0)$."))]


# ------------------------------------------------------------------ Integration
@q(IN, "Integration by parts with x and an exponential", "medium", 36)
def _():
    A, hi, K = r(1, 4), r(1, 3), r(1, 5)
    f = K * x * e_(A * x)
    F_ = K * x * e_(A * x) / A - K * e_(A * x) / A**2
    v = sp.expand(F_.subs(x, hi) - F_.subs(x, 0))
    ok(near(area(f, 0, hi), v))
    ex = e_(A * x)
    two = lambda i, s_, j: f"${tex(i)} {s_} {tex(j)}$"
    p1, p2 = K * x * ex / A, K * ex / Q(A) ** 2
    return T(r"Find the exact value of $\int_0^{<hi>} <f>\,dx$."), [
        S("Integration", "Which expression is the integral, before the limits are used?", two(p1, "-", p2), [two(p1, "+", p2), two(p1, "-", p2 * A) if A > 1 else two(p2, "-", p1), f"${tex(K * x**2 * ex / (2 * A))}$", two(p1 * A * A, "-", p2 * A**2) if A > 1 else ""], "Differentiate the $x$ term and integrate the exponential."),
        S("Value", "What is the exact value of the integral?", v, [sp.expand(F_.subs(x, hi)), sp.expand(v - 2 * Q(K, A * A)), -v, sp.expand(v + K)], T(r"At $x = 0$ the expression is $<w>$, which is subtracted.", w=-Q(K, A * A)))]


@q(IN, "Integration by parts with ln x", "hard", 36)
def _():
    N, hi, K = r(1, 4), c(2, 3, 4, 5), r(1, 4)
    f = K * x**N * ln(x)
    N1 = N + 1
    F_ = K * x**N1 * ln(x) / N1 - K * x**N1 / sp.Integer(N1) ** 2
    L = sp.Symbol("L")
    v = K * Q(hi**N1, N1) * L - Q(K * (hi**N1 - 1), N1 * N1)
    show = lambda i, j: f"${tex(i)}\\ln {hi} {sg(j)}$"
    c1, c2 = Q(K * hi**N1, N1), -Q(K * (hi**N1 - 1), N1 * N1)
    ok(near(area(f, 1, hi), c1 * ln(hi) + c2))
    p1, p2 = K * x**N1 * ln(x) / N1, K * x**N1 / sp.Integer(N1) ** 2
    two = lambda i, s_, j: f"${tex(i)} {s_} {tex(j)}$"
    return T(r"Find the exact value of $\int_1^{<hi>} <f>\,dx$."), [
        S("Integration", "Which expression is the integral, before the limits are used?", two(p1, "-", p2), [two(p1, "+", p2), two(p1, "-", p2 * N1), f"${tex(K * x**N1 / N1 * ln(x)**2 / 2)}$"], T(r"Integrate $<i>$ and differentiate $\ln x$.", i=K * x**N)),
        S("Value", "What is the exact value of the integral?", show(c1, c2), [show(c1, -c2), show(c1, -Q(K * hi**N1, N1 * N1)), show(c1 * N1, c2), show(c1, c2 * N1)], r"$\ln 1 = 0$, so only the second term contributes at the lower limit.")]


@q(IN, "Definite integral using partial fractions", "hard", 36)
def _():
    P_, R_, p, s, lo = r(1, 4), nz(-4, 4), r(1, 5), r(1, 5), r(0, 1)
    need(p != s and P_ + R_ != 0)
    hi = lo + r(1, 4)
    num = sp.expand(P_ * (x + s) + R_ * (x + p))
    d1, d2 = x + p, x + s
    need(num.coeff(x, 0) != 0)
    v = sp.nsimplify(Q(hi + p, lo + p) ** P_ * Q(hi + s, lo + s) ** R_)
    need(v != 1 and v.p < 4000 and v.q < 4000)
    ok(near(area(num / (d1 * d2), lo, hi), ln(v)))
    fr = lambda i, j: f"${tex(i / d1)} {'+' if j > 0 else '-'} {tex(abs(j) / d2)}$"
    lg = lambda i: rf"$\ln {tex(i)}$" if i.q == 1 else rf"$\ln\left({tex(i)}\right)$"
    li = lambda i, j: rf"${'' if abs(i) == 1 else abs(i)}\ln({tex(d1)}) {sg(j, chr(92) + 'ln(' + tex(d2) + ')')}$"
    return T(r"Find the exact value of $\int_{<lo>}^{<hi>} \frac{<num>}{(<d1>)(<d2>)}\,dx$, giving the answer as a single logarithm."), [
        S("Partial fractions", "What is the integrand in partial fractions?", fr(P_, R_), [fr(R_, P_) if R_ > 0 else fr(-R_, -P_), fr(P_, -R_), fr(P_ + 1, R_)], T(r"$A = <P_>$ goes with $<d1>$ and $B = <R_>$ goes with $<d2>$.")),
        S("Integration", "Which expression is the integral, before the limits are used?", li(P_, R_), [li(P_, -R_), li(P_ + 1, R_), f"${tex(-P_ / d1**2)} {sg(-R_)} {tex(1 / d2**2)}$" if False else li(P_, R_ * 2), li(P_ * 2, R_)], "Each fraction integrates to a logarithm."),
        S("Value", "What is the exact value of the integral?", lg(v), [lg(1 / v), lg(Q(hi + p, lo + p) ** P_ * Q(hi + s, lo + s) ** (-R_)), lg(v * 2), lg(v + 1)], "Use the limits and combine the logarithms.")]


@q(IN, "Integrating a squared sine or cosine", "medium", 36)
def _():
    m, hi, K, fn = r(1, 3), c(pi / 4, pi / 6, pi / 3, pi / 2, pi / 12), r(1, 4), c("sin", "cos")
    F = {"sin": sin, "cos": cos}[fn]
    s_ = -1 if fn == "sin" else 1
    f = K * F(m * x) ** 2
    v = K * hi / 2 + s_ * Q(K) * sin(2 * m * hi) / (4 * m)
    ok(near(area(f, 0, hi), v))
    need(sin(2 * m * hi) != 0)
    K_, mx, m2 = "" if K == 1 else K, tex(m * x), tex(2 * m * x)
    form = lambda a_, sgn, g_: rf"${a_}({'1 ' + sgn} \{g_} {m2})$"
    half = tex(Q(K, 2)) if K != 2 else ""
    idn = lambda sgn: rf"${half}(1 {sgn} \cos {m2})$" if half else rf"$1 {sgn} \cos {m2}$"
    good, bad = ("-", "+") if fn == "sin" else ("+", "-")
    mm = tex(sp.Integer(m) * x)
    return T(r"Find the exact value of $\int_0^{<hi>} <K_>\<fn>^2 <i>\,dx$.", i=mx), [
        S("Identity", "Which expression is equal to the integrand?", idn(good), [idn(bad), rf"${half}(1 {good} \cos {mx})$" if half else rf"$1 {good} \cos {mx}$", rf"${K_}(1 {good} \cos {m2})$" if half else rf"$2(1 {good} \cos {m2})$"], "Use the double angle formula for cosine."),
        S("Value", "What is the exact value of the integral?", v, [K * hi / 2 - s_ * Q(K) * sin(2 * m * hi) / (4 * m), K * hi / 2 + s_ * Q(K) * sin(2 * m * hi) / 2, K * hi / 2, 2 * v], T(r"Integrate term by term; the expression is zero at $x = 0$."))]


@q(IN, "Integral giving an inverse tangent", "easy", 12)
def _():
    A, K = r(1, 8), r(1, 9)
    up = c(sp.Integer(1), sqrt(3), 1 / sqrt(3))
    hi = A * up
    f = K / (x**2 + A * A)
    v = Q(K, A) * sp.atan(up)
    ok(near(area(f, 0, hi), v))
    A2 = A * A
    inv = lambda cf, d: rf"${'' if cf == 1 else tex(cf)}\tan^{{-1}}{'x' if d == 1 else chr(92) + 'left(' + chr(92) + 'frac{x}{' + str(d) + '}' + chr(92) + 'right)'}$"
    return T(r"Find the exact value of $\int_0^{<hi>} <f>\,dx$."), [
        S("Integration", "Which expression is the integral, before the limits are used?", inv(Q(K, A), A), [inv(Q(K), A), rf"${'' if K == 1 else K}\ln({tex(x**2 + A2)})$", inv(Q(K, A2), A), inv(Q(K, A), A2), inv(Q(K * A), A)], T(r"The standard integral has $a = <A>$.")),
        S("Value", "What is the exact value of the integral?", v, [v * A, K * sp.atan(up) / A2, v * 2, v / 2, v * 3], T(r"$\tan^{-1}$ of $<up>$ is $<i>$.", i=sp.atan(up)))]


@q(IN, "Integral of the form f'(x) over f(x)", "easy", 36)
def _():
    A, B, K, lo = r(1, 4), r(1, 9), r(1, 4), r(0, 2)
    hi = lo + r(1, 3)
    f = K * x / (A * x**2 + B)
    p, s = A * lo * lo + B, A * hi * hi + B
    v = Q(K, 2 * A) * ln(Q(s, p))
    ok(near(area(f, lo, hi), v))
    need(math.gcd(p, s) < min(p, s))
    inn = tex(A * x**2 + B)
    form = lambda cf: rf"${'' if cf == 1 else tex(cf)}\ln({inn})$"
    val = lambda cf, i: rf"${'' if cf == 1 else tex(cf)}\ln\left({tex(i)}\right)$"
    cf = Q(K, 2 * A)
    return T(r"Find the exact value of $\int_{<lo>}^{<hi>} <f>\,dx$."), [
        S("Integration", "Which expression is the integral, before the limits are used?", form(cf), [form(Q(K)), form(cf * 2), form(Q(2 * A * K)), form(Q(K, 2)), form(cf / 2)], T(r"The derivative of $<inn>$ is $<i>$, so a factor of $<cf>$ is needed.", i=2 * A * x)),
        S("Value", "What is the exact value of the integral?", val(cf, Q(s, p)), [val(cf, Q(p, s)), val(cf * 2, Q(s, p)), val(cf, Q(s - p)) if s - p > 1 else val(cf, Q(s + p)), val(cf / 2, Q(s, p))], T(r"The bracket is $<s>$ at the upper limit and $<p>$ at the lower limit."))]


# ------------------------------------------------------------------ Numerical solution
@q(NM, "Iteration for a root of a cubic", "easy", 36)
def _():
    A, B = r(1, 9), r(2, 30)
    f = lambda v: v**3 + A * v - B
    root = float(mpmath.findroot(f, 1.5))
    need(root > 0.6)
    lo = math.floor(root)
    need(0.06 < root - lo < 0.94 and lo > 0)
    it = lambda v: (B - A * v) ** (1 / 3) if B - A * v > 0 else 0
    need(A / (3 * root**2) < 0.6)
    x0 = f"{lo + 0.5:g}"
    xs = [float(x0)]
    for _i in range(200):
        need(B - A * xs[-1] > 0)
        xs.append(it(xs[-1]))
    ok(near(xs[-1], root) and f(lo) < 0 < f(lo + 1))
    hi, x1, D2 = lo + 1, f"{xs[1]:.4f}", lambda v: f"${v:.2f}$"
    need(abs(root * 100 - math.floor(root * 100) - 0.5) > 0.05)
    eq, fa, fb = tex(x**3 + A * x - B), f(lo), f(lo + 1)
    s4 = lambda v: f"${v:.4f}$"
    Ax = tex(A * x)
    A_ = "" if A == 1 else A
    return T(r"The equation $<eq> = 0$ has one real root, $\alpha$. Find the two consecutive integers between which $\alpha$ lies. Use the iterative formula $x_{n+1} = \sqrt[3]{<B> - <A_>x_n}$ with $x_0 = <x0>$ to find $\alpha$ correct to 2 decimal places."), [
        S("Locating the root", r"Between which integers does $\alpha$ lie?", pair(lo, hi), [pair(lo - 1, lo), pair(hi, hi + 1), pair(hi + 1, hi + 2)], T(r"The left-hand side is $<fa>$ at $x = <lo>$ and $<fb>$ at $x = <hi>$: the sign changes.")),
        S("First iteration", "What is $x_1$, correct to 4 decimal places?", s4(xs[1]), [s4((B + A * xs[0]) ** (1 / 3)), s4(math.sqrt(B - A * xs[0])), s4(xs[2]) if x1 != f"{xs[2]:.4f}" else "", s4((B - A * xs[0]) / 3)], T(r"The cube root of $<B> - <A> \times <x0>$ is $<x1>$.")),
        S("Root", r"What is $\alpha$, correct to 2 decimal places?", D2(root), [D2(root + 0.03), D2(root - 0.04), D2(root + 0.1)], "Continue until the values agree to 2 decimal places.")]


@q(NM, "Equation solved by an iterative formula", "medium", 36)
def _():
    A, B, C = r(2, 9), r(1, 12), r(1, 4)
    # limit of x = (A x + B)/(x + C): x^2 + (C - A) x - B = 0
    f = x**2 + (C - A) * x - B
    need(C != A)
    disc = (C - A) ** 2 + 4 * B
    root = (A - C + math.sqrt(disc)) / 2
    need(not sqrt(disc).is_integer and abs((A * C - B) / (root + C) ** 2) < 0.6 and A * C != B)
    v = 2.0
    x1 = (2 * A + B) / (2 + C)
    for _i in range(300):
        v = (A * v + B) / (v + C)
    ok(near(v, root))
    al = (A - C + sqrt(disc)) / 2
    xe = lambda w: f"${tex(sp.expand(w))} = 0$"
    s4 = lambda w: f"${w:.4f}$"
    return T(r"The sequence given by $x_{n+1} = \frac{<i>x_n + <B>}{x_n + <C>}$ with $x_1 = 2$ converges to $\alpha$. Find $x_2$, an equation satisfied by $\alpha$, and the exact value of $\alpha$.", i=A), [
        S("Second term", "What is $x_2$, correct to 4 decimal places?", s4(x1), [s4((2 * A + B) / 2 + C), s4((2 * A - B) / (2 + C)), s4((2 * A + C) / (2 + B)), s4((A * x1 + B) / (x1 + C))], T(r"Substitute $x_1 = 2$: $<i> \div <j>$.", i=2 * A + B, j=2 + C)),
        S("Equation", r"Which equation is satisfied by $\alpha$?", xe(f), [xe(x**2 + (A - C) * x - B), xe(x**2 + (C - A) * x + B), xe(x**2 + (A + C) * x - B)], r"At the limit $x_{n+1} = x_n = \alpha$. Multiply up and collect terms."),
        S("Exact value", r"What is the exact value of $\alpha$?", al, [(A - C - sqrt(disc)) / 2, (C - A + sqrt(disc)) / 2, A - C + sqrt(disc), (A - C + sqrt(abs(disc - 8 * B))) / 2], "Use the quadratic formula. The terms are all positive, so take the positive root.")]


# ------------------------------------------------------------------ Vectors
def vec(*v):
    return r"\begin{pmatrix} " + r" \\ ".join(tex(i) for i in v) + r" \end{pmatrix}"


def dot(a_, b_):
    return sum(i * j for i, j in zip(a_, b_))


def v3(lo=-4, hi=4):
    return [r(lo, hi) for _ in range(3)]


def vline(p, d, s):
    return rf"\mathbf{{r}} = {vec(*p)} + {s}{vec(*d)}"


@q(VE, "Angle between two vectors", "easy", 36)
def _():
    p, s = v3(), v3()
    d, P2, S2 = dot(p, s), dot(p, p), dot(s, s)
    need(P2 and S2 and d)
    cs = d / math.sqrt(P2 * S2)
    need(0.05 < abs(cs) < 0.98)
    an = math.degrees(math.acos(cs))
    cr = math.sqrt(sum((p[i] * s[(i + 1) % 3] - p[(i + 1) % 3] * s[i]) ** 2 for i in range(3)))
    ok(near(math.degrees(math.atan2(cr, d)), an))
    vp, vs = vec(*p), vec(*s)
    dd = lambda v: rf"${D1(v)}^\circ$"
    mg = sqrt(P2) * sqrt(S2)
    wr = sum(abs(i * j) for i, j in zip(p, s))
    return T(r"With respect to the origin $O$, $\overrightarrow{OA} = <vp>$ and $\overrightarrow{OB} = <vs>$. Find angle $AOB$."), [
        S("Scalar product", r"What is the value of $\overrightarrow{OA} \cdot \overrightarrow{OB}$?", d, [-d, wr, d + 2, d - 3, sum(p) * sum(s)], "Multiply matching components and add."),
        S("Product of lengths", r"What is the value of $|\overrightarrow{OA}| \times |\overrightarrow{OB}|$?", mg, [sp.Integer(P2 * S2), sqrt(P2) + sqrt(S2), sqrt(P2 + S2)], T(r"The lengths are $\sqrt{<P2>}$ and $\sqrt{<S2>}$.")),
        S("Angle", "What is angle $AOB$?", dd(an), [dd(180 - an), dd(abs(90 - an)), dd(an / 2), dd(an + 12)], T(r"$\cos AOB$ is the scalar product divided by the product of the lengths, which is $<cs>$."))]


@q(VE, "Point where two lines meet", "medium", 36)
def _():
    X, d1, d2, l1, l2 = v3(-5, 6), v3(-3, 3), v3(-3, 3), nz(-3, 3), nz(-3, 3)
    cr = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]]
    need(any(cr) and sum(map(bool, d1)) >= 2 and sum(map(bool, d2)) >= 2 and l1 != l2)
    p1, p2 = [i - l1 * j for i, j in zip(X, d1)], [i - l2 * j for i, j in zip(X, d2)]
    la, mu = sp.symbols("la mu")
    sol = sp.solve([p1[i] + la * d1[i] - p2[i] - mu * d2[i] for i in range(3)], [la, mu])
    ok(sol == {la: l1, mu: l2})
    e1, e2 = vline(p1, d1, r"\lambda"), vline(p2, d2, r"\mu")
    P = lambda v: "$(" + ", ".join(map(str, v)) + ")$"
    two = lambda i, j: rf"$\lambda = {i}$, $\mu = {j}$"
    at = lambda p, d, i: [m + i * j for m, j in zip(p, d)]
    return T(r"The lines $l$ and $m$ have equations $<e1>$ and $<e2>$. Show that the lines intersect by finding the point where they meet."), [
        S("Parameters", "What are the values of the parameters at the point of intersection?", two(l1, l2), [two(l2, l1), two(-l1, -l2), two(l1, -l2), two(-l1, l2)], "Solve two of the component equations together, then check them in the third."),
        S("Point", "What are the coordinates of the point of intersection?", P(X), [P(at(p1, d1, -l1)), P(at(p2, d2, l1)), P(at(p1, d1, l2)), P(p1)], T(r"Substitute $\lambda = <l1>$ into the equation of $l$, or $\mu = <l2>$ into the equation of $m$."))]


@q(VE, "Foot of a perpendicular to a line", "hard", 36)
def _():
    F_, d, l0 = v3(-3, 5), v3(-2, 3), nz(-2, 3)
    need(sum(map(bool, d)) == 3)
    w = v3(-4, 4)
    need(dot(w, d) == 0 and any(w))
    A, P = [i - l0 * j for i, j in zip(F_, d)], [i + j for i, j in zip(F_, w)]
    D2, W2 = dot(d, d), dot(w, w)
    dist = lambda s_: sum((A[i] + s_ * d[i] - P[i]) ** 2 for i in range(3))
    ok(dist(l0) == W2 and all(dist(l0 + e) > W2 for e in (0.01, -0.01)))
    eq = vline(A, d, r"\lambda")
    pt3 = lambda v: "$(" + ", ".join(map(str, v)) + ")$"
    Ps = ", ".join(map(str, P))
    at = lambda s_: [A[i] + s_ * d[i] for i in range(3)]
    AP2 = sum((A[i] - P[i]) ** 2 for i in range(3))
    return T(r"The line $l$ has equation $<eq>$ and the point $P$ has coordinates $(<Ps>)$. Find the coordinates of the foot of the perpendicular from $P$ to $l$, and the exact perpendicular distance."), [
        S("Parameter", r"What is the value of $\lambda$ at the foot of the perpendicular?", l0, [-l0, l0 + 1, l0 - 1 if l0 != 1 else 3, sp.Integer(l0 * D2)], T(r"The vector from $P$ to a point on $l$ must have zero scalar product with the direction of $l$, which gives $\lambda = <l0>$.")),
        S("Foot", "What are the coordinates of the foot of the perpendicular?", pt3(F_), [pt3(at(-l0)), pt3(at(l0 + 1)), pt3(w), pt3(A)], T(r"Substitute $\lambda = <l0>$ into the equation of $l$.")),
        S("Distance", "What is the exact perpendicular distance from $P$ to $l$?", sqrt(W2), [sp.Integer(W2), sqrt(AP2), sqrt(D2), sqrt(W2 + D2)], T(r"The distance from $P$ to the foot is $\sqrt{<W2>}$."))]


@q(VE, "Length and unit vector", "easy", 36)
def _():
    d, sc = c((1, 2, 2), (2, 3, 6), (1, 4, 8), (4, 4, 7), (2, 6, 9), (6, 6, 7), (0, 3, 4), (2, 10, 11)), r(1, 2)
    d = [i * c(1, -1) * sc for i in g.sample(d, 3)]
    A = v3(-5, 5)
    B = [i + j for i, j in zip(A, d)]
    L = int(math.sqrt(dot(d, d)))
    ok(L * L == dot(d, d) and near(sum((i / L) ** 2 for i in d), 1))
    P, R_ = ", ".join(map(str, A)), ", ".join(map(str, B))
    un = lambda i, v: rf"$\frac{{1}}{{{i}}}{vec(*v)}$"
    V = lambda v: f"${vec(*v)}$"
    s_ = [i + j for i, j in zip(A, B)]
    return T(r"The points $A$ and $B$ have coordinates $(<P>)$ and $(<R_>)$. Find the vector $\overrightarrow{AB}$, its length, and a unit vector in the direction of $\overrightarrow{AB}$."), [
        S("Vector AB", r"What is $\overrightarrow{AB}$?", V(d), [V([-i for i in d]), V(s_), V([Q(i, 2) if i % 2 else i // 2 for i in s_])], "Position vector of $B$ minus position vector of $A$."),
        S("Length", "What is the length of $AB$?", L, [L * L, sum(map(abs, d)), sqrt(sum(map(abs, d))), L + 1], T(r"The squares of the components add up to $<i>$, so the length is $<L>$.", i=L * L)),
        S("Unit vector", r"Which is the unit vector in the direction of $\overrightarrow{AB}$?", un(L, d), [un(L * L, d), un(L, [-i for i in d]), V(d), un(L, s_)], T(r"Divide $\overrightarrow{AB}$ by its length, $<L>$."))]


# ------------------------------------------------------------------ Differential equations
@q(DE, "Separating the variables", "medium", 36)
def _():
    A, N, Y0 = r(1, 6), r(1, 3), r(1, 6)
    # dy/dx = A x^N y, y = Y0 at x = 0
    N1 = N + 1
    ex = Q(A, N1) * x**N1
    sol = Y0 * e_(ex)
    X = 1
    ok(near(slope(sol, 0.8), (A * x**N * sol).subs(x, 0.8), 1e-4) and sol.subs(x, 0) == Y0)
    rh = f"{tex(A * x**N)}y"
    Y1 = sol.subs(x, X)
    ge = lambda i: rf"$\ln y = {tex(i)} + c$"
    ys = lambda i: f"$y = {tex(i)}$"
    return T(r"The variables $x$ and $y$ satisfy the differential equation $\frac{dy}{dx} = <rh>$, where $y > 0$. It is given that $y = <Y0>$ when $x = 0$. Solve the differential equation, and find the exact value of $y$ when $x = 1$."), [
        S("Integration", "Which general solution is correct?", ge(ex), [ge(A * x**N1), ge(A * N * x ** (N - 1)) if N > 1 else ge(sp.Integer(A)), rf"$\frac{{y^2}}{{2}} = {tex(ex)} + c$", rf"$y = {tex(ex)} + c$"], T(r"Divide by $y$, then integrate $\frac{1}{y}$ and $<i>$.", i=A * x**N)),
        S("Particular solution", "What is the solution for $y$?", ys(sol), [ys(e_(ex) + Y0 - 1) if Y0 > 1 else ys(e_(ex) + 1), ys(e_(Y0 * ex)) if Y0 > 1 else ys(2 * e_(ex)), ys(Y0 * e_(-ex)), ys(e_(ex + Y0))], T(r"$y = <Y0>$ at $x = 0$ gives $c = \ln <Y0>$.")),
        S("Value of y", "What is the exact value of $y$ when $x = 1$?", Y1, [Y0 * e_(A), Y0 + e_(Q(A, N1)), Y0 * e_(-Q(A, N1)), 2 * Y1], T(r"Substitute $x = 1$ into $y = <sol>$."))]


@q(DE, "Exponential growth or decay model", "easy", 36)
def _():
    N0, T1 = c(50, 80, 100, 120, 200, 250, 300, 400, 500), r(2, 10)
    ra, grow = c((Q(3, 2), 1), (Q(2), 1), (Q(5, 4), 1), (Q(4, 5), 0), (Q(1, 2), 0), (Q(3, 5), 0), (Q(3, 4), 0))
    N1 = N0 * ra
    need(N1.q == 1)
    T2 = T1 * c(2, 3)
    kk = math.log(ra) / T1
    v = N0 * ra ** (T2 // T1)
    ok(near(N0 * math.exp(kk * T2), v))
    Tm = math.log(10 if grow else 0.1) / kk
    tgt = N0 * 10 if grow else N0 // 10
    need(tgt == N0 * 10 or N0 % 10 == 0)
    kx = lambda i, j: rf"$\frac{{1}}{{{j}}}\ln {tex(i)}$" if Q(i).q == 1 else rf"$\frac{{1}}{{{j}}}\ln\left({tex(i)}\right)$"
    return T(r"The number $N$ of bacteria in a sample at time $t$ hours satisfies $\frac{dN}{dt} = kN$, where $k$ is a constant. When $t = 0$, $N = <N0>$, and when $t = <T1>$, $N = <N1>$. Find the exact value of $k$, the value of $N$ when $t = <T2>$, and the time at which $N = <tgt>$."), [
        S("Form of the solution", "Which is the solution for $N$?", T("$N = <N0>e^{kt}$"), [T("$N = e^{kt} + <i>$", i=N0 - 1), T("$N = <N0>e^{-kt}$"), T("$N = <N0>kt$")], T(r"Separate the variables and use $N = <N0>$ at $t = 0$.")),
        S("Value of k", "What is the exact value of $k$?", kx(ra, T1), [kx(1 / ra, T1), rf"${T1}\ln\left({tex(ra)}\right)$", kx(N1, T1)], T(r"$e^{<T1>k} = <ra>$.")),
        S("Later value", T("What is the value of $N$ when $t = <T2>$, to 3 significant figures?"), U(v), [U(N0 + (N1 - N0) * (T2 // T1)), U(N1 * (T2 // T1)), U(v * ra), U(N0 / ra)], T(r"$<i>$ hours is $<j>$ lots of $<T1>$ hours, so multiply by $<ra>$ that many times.", i=T2, j=T2 // T1)),
        S("Time", T(r"At what time, in hours, is $N = <tgt>$?"), U(Tm), [U(Tm / 2), U(T1 * 10), U(Tm + T1), U(2.302585 * T1)], T(r"$e^{kt} = <i>$, so $t = \frac{1}{k}\ln <j>$, which is $<Tm>$.", i="10" if grow else "0.1", j="10" if grow else "0.1"))]


@q(DE, "Separable equation with y squared", "hard", 36)
def _():
    A, B, Y0 = r(1, 4), nz(-4, 6), r(1, 4)
    # dy/dx = (2A x + B) y^2 ; y = Y0 at x=0 -> -1/y = A x^2 + B x - 1/Y0 -> y = Y0 / (1 - Y0(Ax^2+Bx))
    den = sp.expand(1 - Y0 * (A * x**2 + B * x))
    sol = Y0 / den
    X = c(-1, 1, 2)
    dv = den.subs(x, X)
    need(dv != 0 and all(den.subs(x, Q(X * i, 50)) > 0 for i in range(51)))
    v = Q(Y0, dv)
    ok(near(slope(sol, 0.05), ((2 * A * x + B) * sol**2).subs(x, 0.05), 1e-3) and sol.subs(x, 0) == Y0)
    li = tex(2 * A * x + B)
    ic = tex(A * x**2 + B * x)
    ys = lambda i, j: rf"$y = \frac{{{tex(i)}}}{{{tex(sp.expand(j))}}}$"
    K = -Q(1, Y0)
    return T(r"The variables $x$ and $y$ satisfy the differential equation $\frac{dy}{dx} = (<li>)y^2$, and $y = <Y0>$ when $x = 0$. Solve the differential equation, and find the value of $y$ when $x = <X>$."), [
        S("Integration", "Which general solution is correct?", T(r"$-\frac{1}{y} = <ic> + c$"), [T(r"$\frac{1}{y} = <ic> + c$"), T(r"$\ln(y^2) = <ic> + c$"), T(r"$\frac{y^3}{3} = <ic> + c$")], r"Divide by $y^2$ and integrate both sides."),
        S("Constant", "What is the value of $c$?", K, [-K, sp.Integer(Y0) if Y0 > 1 else 2, K * 2, K - 1], T(r"Put $x = 0$ and $y = <Y0>$.")),
        S("Solution", "What is $y$ in terms of $x$?", ys(Y0, den), [ys(Y0, 1 + Y0 * (A * x**2 + B * x)), ys(1, den) if Y0 > 1 else ys(2, den), ys(-Y0, den)], "Rearrange to make $y$ the subject."),
        S("Value of y", T("What is the value of $y$ when $x = <X>$?"), v, [-v, Q(Y0, 2 - dv) if dv != 2 else v + 1, 1 / v if v not in (1, -1) else v + 2, v + 1], T(r"The bottom of the fraction is $<dv>$ at $x = <X>$."))]


# ------------------------------------------------------------------ Complex numbers
def cz(p, s):
    if s == 0:
        return f"{p}"
    i = ("" if abs(s) == 1 else tex(abs(s))) + "i"
    return (f"{tex(p)} {'+' if s > 0 else '-'} {i}") if p else (i if s > 0 else f"-{i}")


def zq(z):
    """Complex rational (pair) as LaTeX, over a common denominator-free form."""
    return f"${cz(*z)}$"


def cm(a_, b_):
    return (a_[0] * b_[0] - a_[1] * b_[1], a_[0] * b_[1] + a_[1] * b_[0])


@q(CN, "Product and quotient of complex numbers", "easy", 36)
def _():
    w = (nz(-3, 3), nz(-3, 3))
    qo = (nz(-4, 4), nz(-4, 4))
    zv = cm(w, qo)
    need(all(zv) and zv != w)
    pr = cm(zv, w)
    need(all(pr))
    ok(near(abs(complex(*zv) / complex(*w) - complex(*qo)), 0) and complex(*zv) * complex(*w) == complex(*pr))
    z1, w1, M2 = cz(*zv), cz(*w), w[0] ** 2 + w[1] ** 2
    wc = (w[0], -w[1])
    zc = cm(zv, wc)
    return T(r"The complex numbers $z$ and $w$ are given by $z = <z1>$ and $w = <w1>$. Find $zw$ and $\frac{z}{w}$ in the form $x + iy$, where $x$ and $y$ are real."), [
        S("Product", "What is $zw$?", zq(pr), [zq((zv[0] * w[0] + zv[1] * w[1], pr[1])), zq((zv[0] * w[0], zv[1] * w[1])), zq((pr[0], -pr[1])), zq((pr[0], pr[1] + 2))], "Expand the brackets and use $i^2 = -1$."),
        S("Denominator", r"What real number is $w$ multiplied by its conjugate?", M2, [abs(w[0] ** 2 - w[1] ** 2) or M2 + 1, abs(w[0]) + abs(w[1]), sqrt(M2), 2 * M2], T(r"$(<i>)^2 + (<j>)^2 = <M2>$.", i=w[0], j=w[1])),
        S("Quotient", r"What is $\frac{z}{w}$?", zq(qo), [zq(zc) if M2 > 1 else zq((1, 1)), zq((-qo[0], qo[1])), zq((qo[0], -qo[1])), zq((qo[1], qo[0]))], T(r"Multiply top and bottom by the conjugate of $w$ to get $<i>$ over $<M2>$.", i=cz(*zc)))]


@q(CN, "Modulus and argument", "easy", 36)
def _():
    kk, (a_, b_, M0, ag) = r(1, 5), c((1, 1, sqrt(2), pi / 4), (1, sqrt(3), 2, pi / 3), (sqrt(3), 1, 2, pi / 6))
    sx, sy, N = c(1, -1), c(1, -1), r(2, 4)
    A, B = kk * a_ * sx, kk * b_ * sy
    M_ = kk * M0
    ar = {(1, 1): ag, (-1, 1): pi - ag, (-1, -1): ag - pi, (1, -1): -ag}[(sx, sy)]
    ok(near(cmath.phase(complex(A, B)), ar) and near(abs(complex(A, B)), M_))
    i_ = tex(abs(B)) if abs(B) != 1 else ""
    z1 = f"{tex(A)} {'+' if sy > 0 else '-'} {i_}i" if "sqrt" in tex(B) or abs(B) == 1 or B.is_integer else ""
    if "sqrt" in tex(B):
        z1 = f"{tex(A)} {'+' if sy > 0 else '-'} ({tex(abs(B))})i"
    mod_n = sp.expand(M_**N)
    return T(r"The complex number $z$ is given by $z = <z1>$. Find the modulus and argument of $z$, with $-\pi < \arg z \leq \pi$, and the modulus of $z^<N>$."), [
        S("Modulus", "What is the modulus of $z$?", M_, [sp.expand(M_**2), abs(A) + abs(B), M_ * 2, sqrt(M_)], "Square root of the sum of the squares of the real and imaginary parts."),
        S("Argument", "What is the argument of $z$?", ar, [-ar, pi - ar if ar > 0 else -pi - ar, ag if ar != ag else pi / 2 - ag if ag != pi / 4 else pi / 2, ar / 2], T(r"The related acute angle is $<ag>$; a sketch shows which quadrant $z$ is in.")),
        S("Modulus of the power", T("What is the modulus of $z^<N>$?"), mod_n, [N * M_, M_, sp.expand(M_ ** (N + 1)), mod_n * 2], T(r"Raise the modulus of $z$ to the power $<N>$."))]


@q(CN, "Roots of a quadratic", "easy", 36)
def _():
    p, s = nz(-7, 7), r(1, 9)
    B, C = -2 * p, p * p + s * s
    need(math.gcd(1, 1))
    ok(near(abs(complex(p, s) ** 2 + B * complex(p, s) + C), 0))
    eq = f"z^2 {sg(B, 'z')} + {C}"
    pm = lambda i, j: rf"${i} \pm {'' if j == 1 else j}i$"
    M_ = sqrt(C)
    dis = B * B - 4 * C
    return T(r"Solve the equation $<eq> = 0$, giving the roots in the form $x + iy$, and find the modulus of each root."), [
        S("Discriminant", "What is the discriminant of the equation?", dis, [B * B + 4 * C, -B * B - 4 * C, B * B - C, 2 * dis], T(r"$(<B>)^2 - 4 \times <C> = <dis>$.")),
        S("Roots", "What are the roots?", pm(p, s), [pm(-p, s), pm(p, 2 * s), pm(2 * p, 2 * s), pm(p, s * s) if s > 1 else pm(p, 3)], T(r"Half of $<i> \pm <j>i$.", i=-B, j=2 * s)),
        S("Modulus", "What is the modulus of each root?", M_, [sp.Integer(C), abs(p) + s, sqrt(abs(p * p - s * s)), sqrt(C + 1)], T(r"$\sqrt{(<p>)^2 + <s>^2} = <M_>$."))]


@q(CN, "Square roots of a complex number", "medium", 36)
def _():
    p, s = r(1, 7), nz(-7, 7)
    need(p != abs(s))
    A, B = p * p - s * s, 2 * p * s
    ok(complex(p, s) ** 2 == complex(A, B))
    M_ = p * p + s * s
    z1 = cz(A, B)
    pm = lambda i, j: rf"$\pm({cz(i, j)})$"
    eqs = lambda i, j: f"$x^2 {i} y^2 = {A}$ and ${j} = {B}$"
    return T(r"Find the square roots of the complex number $<z1>$, giving the answers in the form $x + iy$, where $x$ and $y$ are real."), [
        S("Equations", "Which pair of equations must $x$ and $y$ satisfy?", eqs("-", "2xy"), [eqs("+", "2xy"), eqs("-", "xy"), eqs("+", "xy")], T(r"Expand $(x + iy)^2$ and compare real and imaginary parts.")),
        S("Value of x squared", "What is the value of $x^2$?", p * p, [s * s, M_, A, p * p + 1], T(r"Eliminating $y$ gives a quadratic in $x^2$ whose positive root is $<i>$.", i=p * p)),
        S("Square roots", "What are the square roots?", pm(p, s), [pm(p, -s), pm(abs(s), p if s > 0 else -p), pm(p * p, s), pm(p, 2 * s)], T(r"$x = \pm <p>$ and $2xy = <B>$."))]


@q(CN, "Cubic with one complex root given", "hard", 36)
def _():
    p, s, w = nz(-4, 4), r(1, 5), nz(-5, 5)
    qd = [1, -2 * p, p * p + s * s]
    P = sp.expand((x**2 + qd[1] * x + qd[2]) * (x - w))
    need(all(P.coeff(x, i) for i in (1, 2)) and P.coeff(x, 0))
    rt = complex(p, s)
    ok(abs(complex(sp.N(P.subs(x, p + s * sp.I)))) < 1e-9 and P.subs(x, w) == 0)
    zz = sp.Symbol("z")
    eq, root, cj = tex(P.subs(x, zz)), cz(p, s), cz(p, -s)
    C2 = qd[2]
    Zq = lambda i, j: f"${tex(zz**2 + i * zz + j)}$"
    return T(r"It is given that $<root>$ is a root of the equation $<eq> = 0$. Find the other two roots."), [
        S("Second root", "Which other complex number must be a root?", f"${cj}$", [zq((-p, s)), zq((-p, -s)), zq((s, p))], "The coefficients are real, so complex roots come in conjugate pairs."),
        S("Quadratic factor", "Which quadratic has these two complex roots?", Zq(qd[1], C2), [Zq(-qd[1], C2), Zq(qd[1], p * p - s * s) if p * p != s * s else Zq(qd[1], C2 + 1), Zq(qd[1], -C2), Zq(p, C2)], T(r"The roots add to $<i>$ and multiply to $<C2>$.", i=2 * p)),
        S("Real root", "What is the real root?", w, [-w, w + 1, P.coeff(x, 0), C2], T(r"Comparing constant terms, the remaining factor is $<i>$.", i=zz - w))]


@q(CN, "Greatest distance on a circular locus", "medium", 36)
def _():
    (a_, b_, h), sx, sy = c((3, 4, 5), (4, 3, 5), (5, 12, 13), (12, 5, 13), (6, 8, 10), (8, 6, 10), (8, 15, 17)), c(1, -1), c(1, -1)
    R_ = r(1, h - 1)
    A, B = a_ * sx, b_ * sy
    hi, lo = h + R_, h - R_
    ms = [abs(complex(A, B) + R_ * cmath.exp(1j * i / 500)) for i in range(3142)]
    ok(abs(max(ms) - hi) < 1e-3 and abs(min(ms) - lo) < 1e-3)
    inn = cz(-A, -B)
    inn = f"z {'+' if -A > 0 else '-'} {a_} {'+' if -B > 0 else '-'} {b_}i"
    cen = lambda i, j: f"${cz(i, j)}$"
    return T(r"The complex number $z$ satisfies $|<inn>| = <R_>$. Find the greatest and least possible values of $|z|$."), [
        S("Centre", "The locus of $z$ is a circle. Which complex number is at its centre?", cen(A, B), [cen(-A, -B), cen(A, -B), cen(-A, B)], "The equation says that the distance from $z$ to the centre is constant."),
        S("Distance to the centre", "What is the distance from the origin to the centre?", h, [a_ + b_, h * h, h + 1, abs(a_ - b_)], T(r"$\sqrt{<a_>^2 + <b_>^2} = <h>$.")),
        S("Greatest and least", "What are the greatest and least values of $|z|$?", pair(hi, lo), [pair(h, R_), pair(hi, h), pair(h * h + R_, h * h - R_), pair(hi, R_)], T(r"Add and subtract the radius: $<h> + <R_>$ and $<h> - <R_>$."))]
