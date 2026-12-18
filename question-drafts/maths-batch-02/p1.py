"""Pure Mathematics 1 templates (Cambridge 9709). See lib.py for the helpers."""
from lib import *

QD, FN, CG, CM, TR, SE, DI, IN = (
    "P1: Quadratics", "P1: Functions", "P1: Coordinate geometry", "P1: Circular measure",
    "P1: Trigonometry", "P1: Series", "P1: Differentiation", "P1: Integration")


# ------------------------------------------------------------------ Quadratics
@q(QD, "Completed square and lowest point", "easy")
def _():
    A, p, m = r(2, 5), nz(-5, 5), nz(-9, 9)
    f = sp.expand(A * (x + p) ** 2 + m)
    c0, X = f.coeff(x, 0), -p
    need(c0 != 0)
    ok(sp.diff(f, x).subs(x, X) == 0 and f.subs(x, X) == m)
    return T(r"The expression $<f>$ is written in the form $<A>(x + b)^2 + c$. Find $b$ and $c$, and hence find the coordinates of the lowest point of the curve $y = <f>$."), [
        S("Value of b", "What is the value of $b$?", p, [-p, 2 * p, A * p, 2 * A * p], T(r"Take out the factor $<A>$ and halve the $x$ coefficient inside the bracket: $b = <p>$.")),
        S("Value of c", "What is the value of $c$?", m, [c0 - p * p, c0 + A * p * p, c0, c0 - (A * p) ** 2], T(r"The constant term is $<A>b^2 + c = <c0>$, so $c = <m>$.")),
        S("Lowest point", "What are the coordinates of the lowest point?", pt(X, m), [pt(p, m), pt(X, c0), pt(m, X), pt(p, c0)], T(r"The square is zero at $x = <X>$, where $y = <m>$."))]


@q(QD, "Line that touches a curve", "medium")
def _():
    s, B, C = r(1, 5), nz(-6, 6), nz(-9, 9)
    K, d = C - s * s, s * s
    m1, m2, fd, ts = B - 2 * s, B + 2 * s, 4 * d, 2 * s
    need(K and m1 and m2 and C + K > 0 and C + K != d)
    crv, kk, Bm = x**2 + B * x + C, sg(K), B
    for mm in (m1, m2):
        ok(sp.discriminant(crv - mm * x - K, x) == 0)
    e = C + K
    return T(r"The line $y = mx <kk>$ is a tangent to the curve $y = <crv>$. Find the possible values of the constant $m$."), [
        S("Equation in x", "Which equation gives the $x$-coordinate of the point of contact?", T(r"$x^2 + (<B> - m)x + <d> = 0$"), [T(r"$x^2 + (<B> + m)x + <d> = 0$"), T(r"$x^2 + (<B> - m)x + <e> = 0$"), T(r"$x^2 + (<B> - m)x - <d> = 0$")], T(r"Put $mx <kk>$ equal to $<crv>$ and collect terms on one side.")),
        S("Condition on m", "Which condition must $m$ satisfy?", T(r"$(<B> - m)^2 = <fd>$"), [T(r"$(<B> - m)^2 > <fd>$"), T(r"$(<B> - m)^2 = <d>$") if fd != d else "", T(r"$(<B> - m)^2 < <fd>$")], T(r"A tangent meets the curve once, so the discriminant is zero: $(<B> - m)^2 - 4 \times <d> = 0$.")),
        S("Values of m", "What are the possible values of $m$?", pair(m1, m2), [pair(B - s, B + s), pair(-m2, -m1), T(r"$<m2>$ only"), pair(B - fd, B + fd)], T(r"$<B> - m = \pm <ts>$, so $m = <m1>$ or $m = <m2>$."))]


@q(QD, "Range of k for no real roots", "medium", 9)
def _():
    j = r(1, 9)
    p = j * (j + 2)
    lo, hi = -2 * j, 4 + 2 * j
    disc = sp.expand(k**2 - 4 * (k + p))
    ok(sorted(sp.solve(disc, k)) == [lo, hi] and disc.subs(k, 2) < 0)
    return T(r"The equation $x^2 + kx + (k + <p>) = 0$ has no real roots, where $k$ is a constant. Find the set of possible values of $k$."), [
        S("Discriminant", "What is the discriminant of the equation, in terms of $k$?", disc, [k**2 - 4 * k + 4 * p, k**2 - k - p, k**2 + 4 * k + 4 * p], T(r"$k^2 - 4(k + <p>) = <disc>$.")),
        S("Critical values", "What are the critical values of $k$?", pair(lo, hi), [pair(-hi, -lo), pair(-j, 2 + j), pair(lo, -lo)], T(r"$<disc> = 0$ factorises to give $k = <lo>$ or $k = <hi>$.")),
        S("Set of values", "What is the set of values of $k$?", T("$<lo> < k < <hi>$"), [T(r"$k < <lo>$ or $k > <hi>$"), T(r"$<lo> \leq k \leq <hi>$"), T(r"$k < <hi>$")], T(r"No real roots needs $<disc> < 0$, which is true between the critical values."))]


@q(QD, "Quadratic inequality", "easy")
def _():
    p, s, A = r(-7, 2), r(3, 9), r(1, 3)
    f = sp.expand(A * (x - p) * (x - s))
    L, R_ = A * x**2, A * x**2 - f
    need(p + s != 0 and p * s != 0)
    ok(all((L - R_).subs(x, v) > 0 for v in (p - 1, s + 1)) and (L - R_).subs(x, p) == 0 == (L - R_).subs(x, s))
    return T(r"Solve the inequality $<L> > <R_>$."), [
        S("Critical values", "What are the critical values of $x$?", pair(p, s), [pair(-s, -p), pair(p, -s), pair(-p, s)], T(r"$<f> = 0$ gives $x = <p>$ and $x = <s>$.")),
        S("Solution", "What is the solution of the inequality?", T(r"$x < <p>$ or $x > <s>$"), [T(r"$<p> < x < <s>$"), T(r"$x > <s>$ only"), T(r"$x \leq <p>$ or $x \geq <s>$")], T(r"$<f> > 0$ outside the critical values, because the curve has a minimum."))]


@q(QD, "Equation in the square root of x", "medium")
def _():
    p, s = r(1, 6), r(2, 9)
    need(p < s)
    A, B, s1, s2 = p + s, p * s, p * p, s * s
    ok(all(v - A * sqrt(v) + B == 0 for v in (s1, s2)))
    f = u**2 - A * u + B
    ue = lambda e: f"${tex(e)} = 0$"
    return T(r"Solve the equation $x - <A>\sqrt{x} + <B> = 0$."), [
        S("Substitution", r"With $u = \sqrt{x}$, which equation is satisfied by $u$?", ue(f), [ue(u**2 + A * u + B), ue(u**2 - A * u - B), ue(u - A * u**2 + B)], T(r"Since $x = u^2$, the equation becomes $<f> = 0$.")),
        S("Values of u", "What are the values of $u$?", pair(p, s), [pair(-s, -p), pair(-p, s), pair(p, s + 1), pair(1, B)], T(r"$(u - <p>)(u - <s>) = 0$.")),
        S("Solutions", "What are the solutions for $x$?", pair(s1, s2), [pair(p, s), T(r"$\sqrt{<p>}$ and $\sqrt{<s>}$"), T("$<s2>$ only")], T(r"$x = u^2$, so $x = <s1>$ or $x = <s2>$."))]


@q(QD, "Where a line crosses a curve", "easy")
def _():
    p, s, m, h = r(-5, 1), r(2, 6), nz(-4, 4), nz(-8, 8)
    lin = m * x + h
    crv = sp.expand((x - p) * (x - s) + lin)
    yp, ys = m * p + h, m * s + h
    need(sp.expand(crv - x**2) != 0)
    ok(crv.subs(x, p) == yp and crv.subs(x, s) == ys)
    d, L2 = sp.expand(crv - lin), (p - s) ** 2 + (yp - ys) ** 2
    mx, my, L = Q(p + s, 2), Q(yp + ys, 2), sqrt(L2)
    return T(r"The line $y = <lin>$ meets the curve $y = <crv>$ at the points $A$ and $B$. Find the coordinates of the mid-point of $AB$ and the length of $AB$."), [
        S("x-coordinates", "What are the $x$-coordinates of $A$ and $B$?", pair(p, s), [pair(-s, -p), pair(p, -s), pair(-p, s)], T(r"$<d> = 0$ gives $x = <p>$ or $x = <s>$.")),
        S("Mid-point", "What is the mid-point of $AB$?", pt(mx, my), [pt(Q(s - p, 2), Q(ys - yp, 2)), pt(p + s, yp + ys), pt(mx, Q(ys - yp, 2)), pt(my, mx)], T(r"The points are $(<p>, <yp>)$ and $(<s>, <ys>)$; average the coordinates.")),
        S("Length", "What is the length of $AB$?", L, [s - p + abs(ys - yp), sqrt((p + s) ** 2 + (yp + ys) ** 2), L2, sqrt(L2 + 5)], T(r"$AB^2 = (<s> - (<p>))^2 + (<ys> - (<yp>))^2 = <L2>$, so $AB = <L>$."))]


# ------------------------------------------------------------------ Functions
@q(FN, "Solving a composite function equation", "easy")
def _():
    A, B, C, X = r(2, 5), nz(-7, 7), nz(-5, 5), r(2, 7)
    f, gg = A * x + B, x**2 + C
    comp, v, X2 = sp.expand(A * gg + B), A * (X * X + C) + B, X * X
    need(A * C + B != 0)
    ok(comp.subs(x, X) == v)
    return T(r"The functions f and g are defined for $x > 0$ by $f(x) = <f>$ and $g(x) = <gg>$. Solve the equation $fg(x) = <v>$."), [
        S("Expression for fg(x)", "What is $fg(x)$?", comp, [sp.expand(gg.subs(x, f)), sp.expand(f * gg), A * x**2 + B + C, f + gg], T(r"$fg(x) = <A>(<gg>) + (<B>) = <comp>$.")),
        S("Value of x squared", "What value of $x^2$ satisfies the equation?", X2, [X2 + 2 * C, Q(v - B, A), Q(v, A), X2 + 1, v - B - C], T(r"$<comp> = <v>$ gives $x^2 = <X2>$.")),
        S("Solution", "What is the solution of the equation?", X, [X2, T(r"$\pm <X>$"), -X, 2 * X], T(r"The domain is $x > 0$, so $x = <X>$ only."))]


@q(FN, "Inverse of a fractional function", "medium")
def _():
    A, B, D = r(2, 6), nz(-7, 7), r(1, 6)
    need(A * D + B != 0 and D != B and A != D)
    f, inv = (A * x + B) / (x - D), (D * x + B) / (x - A)
    ok(same(f.subs(x, inv), x))
    X0 = A + c(1, 2, -1)
    nu, de, val, BB = A * x + B, x - D, inv.subs(x, X0), sg(B)
    return T(r"The function f is defined by $f(x) = \frac{<nu>}{<de>}$ for $x \neq <D>$. Find an expression for $f^{-1}(x)$ and the value of $f^{-1}(<X0>)$."), [
        S("Rearranging", "With $y = f(x)$, which line of working is correct?", T(r"$x(y - <A>) = <D>y <BB>$"), [T(r"$x(y + <A>) = <D>y <BB>$"), T(r"$x(y - <A>) = <Bm> - <D>y$", Bm=-B), T(r"$x(y - <A>) = <D>y <o>$", o=sg(-B))], T(r"$y(x - <D>) = <nu>$, then collect the $x$ terms on one side.")),
        S("Inverse function", "What is $f^{-1}(x)$?", inv, [(D * x - B) / (x - A), (D * x + B) / (x + A), (x - D) / (A * x + B), (A * x + B) / (x + D)], T(r"Divide by $y - <A>$ and write $x$ for $y$.")),
        S("Value", T(r"What is the value of $f^{-1}(<X0>)$?"), val, [f.subs(x, X0) if X0 != D else None, -val, val + 1, val - 2], T(r"Substituting $x = <X0>$ gives $<val>$."))]


@q(FN, "Range and inverse of a quadratic", "medium")
def _():
    p, m, w = r(1, 6), nz(-9, 9), r(1, 5)
    f, X, Y, dd, o = sp.expand((x - p) ** 2 + m), p + w, w * w + m, w * w, p - w
    c0 = p * p + m
    need(p != m and c0 not in (0, m, p))
    ok(sp.minimum(f, x) == m and f.subs(x, X) == Y)
    return T(r"The function f is defined by $f(x) = <f>$ for $x \geq <p>$. Find the range of f, an expression for $f^{-1}(x)$, and the solution of $f(x) = <Y>$."), [
        S("Range", "What is the range of f?", T(r"$f(x) \geq <m>$"), [T(r"$f(x) \geq <p>$"), T(r"$f(x) \leq <m>$"), T(r"$f(x) \geq <c0>$")], T(r"$f(x) = (x - <p>)^2 <mm>$ has least value $<m>$, at $x = <p>$.", mm=sg(m))),
        S("Inverse", "What is $f^{-1}(x)$?", p + sqrt(x - m), [p - sqrt(x - m), -p + sqrt(x - m), p + sqrt(x + m)], T(r"The positive square root is needed because $x \geq <p>$.")),
        S("Solution", T(r"What is the solution of $f(x) = <Y>$?"), X, [o, T(r"$<o>$ and $<X>$"), X - p, X + p], T(r"$(x - <p>)^2 = <dd>$ gives $x = <X>$; the other root is less than $<p>$."))]


@q(FN, "Image of a point under transformations", "easy")
def _():
    X, Y, p, s, m = c(2, 4, 6, 8, -2, -4, -6, 12), nz(-6, 6), c(2, 2, 4), r(2, 4), nz(-5, 5)
    need(X % p == 0)
    nx, ny, mm = X // p, s * Y + m, sg(m)
    ok(nx * p == X and Q(ny - m, s) == Y)
    return T(r"The point $P(<X>, <Y>)$ lies on the graph of $y = f(x)$. The graph is transformed to $y = <s>f(<p>x) <mm>$. Find the coordinates of the image of $P$."), [
        S("x-coordinate", "What is the $x$-coordinate of the image?", nx, [X * p, X - p, -nx, X], T(r"The stretch parallel to the $x$-axis has scale factor $\frac{1}{<p>}$, so $x = <nx>$.")),
        S("y-coordinate", "What is the $y$-coordinate of the image?", ny, [s * (Y + m), Y + m, s * Y - m, s * Y], T(r"$<s> \times (<Y>) <mm> = <ny>$."))]


@q(FN, "Equation of a transformed curve", "medium")
def _():
    B, p, m = nz(-5, 5), nz(-4, 4), nz(-6, 6)
    f = x**2 + B * x
    h = sp.expand(f.subs(x, x - p) + m)
    fin = sp.expand(-h)
    ok(all(h.subs(x, v + p) == f.subs(x, v) + m for v in (0, 3, -2)))
    return T(r"The curve $y = <f>$ is translated by $\begin{pmatrix} <p> \\ <m> \end{pmatrix}$ and then reflected in the $x$-axis. Find the equation of the final curve."), [
        S("After the translation", "What is the equation after the translation?", yeq(h), [yeq(f.subs(x, x + p) + m), yeq(f.subs(x, x - p) - m), yeq(f + m), yeq(f.subs(x, x + p) - m)], T(r"Replace $x$ by $x - (<p>)$, then add $<m>$.")),
        S("Final curve", "What is the equation of the final curve?", yeq(fin), [yeq(h.subs(x, -x)), yeq(h), yeq(-h.subs(x, -x)), yeq(fin + 2 * m)], T(r"Reflection in the $x$-axis changes the sign of $y$."))]


# ------------------------------------------------------------------ Coordinate geometry
def circ(h, v, r2):
    s = lambda w, p: f"{w}^2" if p == 0 else f"({w} {sg(-p)})^2"
    return f"${s('x', h)} + {s('y', v)} = {tex(r2)}$"


@q(CG, "Perpendicular bisector", "medium")
def _():
    mx, my, dx, dy = r(-4, 6), r(-4, 6), nz(-4, 4), nz(-4, 4)
    need(abs(dx) != abs(dy))
    ax, ay, bx, by = mx - dx, my - dy, mx + dx, my + dy
    m, pm = Q(dy, dx), Q(-dx, dy)
    L = pm * (x - mx) + my
    ok(all((X - ax) ** 2 + (L.subs(x, X) - ay) ** 2 == (X - bx) ** 2 + (L.subs(x, X) - by) ** 2 for X in (1, 7)))
    return T(r"The points $A$ and $B$ have coordinates $(<ax>, <ay>)$ and $(<bx>, <by>)$. Find the equation of the perpendicular bisector of $AB$."), [
        S("Gradient of AB", "What is the gradient of $AB$?", m, [1 / m, -m, pm], T(r"The change in $y$ divided by the change in $x$ is $<m>$.")),
        S("Mid-point", "What is the mid-point of $AB$?", pt(mx, my), [pt(dx, dy), pt(2 * mx, 2 * my), pt(my, mx), pt(mx + 1, my)], T(r"Average the coordinates: $(<mx>, <my>)$.")),
        S("Equation", "What is the equation of the perpendicular bisector?", yeq(L), [yeq(m * (x - mx) + my), yeq(pm * (x - ax) + ay), yeq((x - mx) / m + my), yeq(pm * (x - bx) + by)], T(r"The gradient is $<pm>$ and the line passes through $(<mx>, <my>)$."))]


@q(CG, "Circle on a given diameter", "easy")
def _():
    h, v, dx, dy = r(-5, 6), nz(-5, 6), nz(-5, 5), nz(-5, 5)
    ax, ay, bx, by, r2 = h - dx, v - dy, h + dx, v + dy, dx * dx + dy * dy
    r4 = 4 * r2
    ok((ax - bx) ** 2 + (ay - by) ** 2 == r4)
    return T(r"The points $A(<ax>, <ay>)$ and $B(<bx>, <by>)$ are at opposite ends of a diameter of a circle. Find the equation of the circle."), [
        S("Centre", "What are the coordinates of the centre?", pt(h, v), [pt(dx, dy), pt(2 * h, 2 * v), pt(v, h), pt(-h, -v)], T(r"The centre is the mid-point of $AB$.")),
        S("Radius squared", "What is the square of the radius?", r2, [r4, 2 * r2, abs(dx) + abs(dy), r2 + 2], T(r"$(<dx>)^2 + (<dy>)^2 = <r2>$. ($AB^2 = <r4>$ is the diameter squared.)")),
        S("Equation", "What is the equation of the circle?", circ(h, v, r2), [circ(-h, -v, r2), circ(h, v, r4), circ(h, v, sqrt(r2))], T(r"Centre $(<h>, <v>)$ and radius squared $<r2>$."))]


@q(CG, "Centre and radius from an expanded equation", "easy")
def _():
    h, v, R_ = nz(-7, 7), nz(-7, 7), r(2, 9)
    K = h * h + v * v - R_ * R_
    need(K != 0)
    eq = f"x^2 + y^2 {sg(-2 * h, 'x')} {sg(-2 * v, 'y')} {sg(K)} = 0"
    F_ = x**2 + y**2 - 2 * h * x - 2 * v * y + K
    ok(F_.subs({x: h + R_, y: v}) == 0 and F_.subs({x: h, y: v - R_}) == 0)
    h2, v2, R2 = h * h, v * v, R_ * R_
    return T(r"A circle has equation $<eq>$. Find its centre and radius."), [
        S("Centre", "What are the coordinates of the centre?", pt(h, v), [pt(-h, -v), pt(2 * h, 2 * v), pt(-2 * h, -2 * v)], T(r"Halve the $x$ and $y$ coefficients and change the signs.")),
        S("Radius", "What is the radius?", R_, [R2, sqrt(abs(K)), sqrt(h2 + v2), sqrt(h2 + v2 + abs(K) + 1)], T(r"$r^2 = <h2> + <v2> - (<K>) = <R2>$, so $r = <R_>$."))]


@q(CG, "Tangent to a circle at a point", "medium")
def _():
    h, v, dx, dy = r(-5, 5), r(-5, 5), nz(-5, 5), nz(-5, 5)
    need(abs(dx) != abs(dy))
    px, py, m, pm, R2 = h + dx, v + dy, Q(dy, dx), Q(-dx, dy), dx * dx + dy * dy
    L = pm * (x - px) + py
    need(L.subs(x, 0) != 0)
    ok(sp.discriminant(sp.expand((x - h) ** 2 + (L - v) ** 2 - R2), x) == 0)
    cq = circ(h, v, R2)
    return T(r"A circle has equation <cq>. The point $P(<px>, <py>)$ lies on the circle. Find the equation of the tangent to the circle at $P$."), [
        S("Gradient of the radius", "What is the gradient of the radius to $P$?", m, [1 / m, pm, -m], T(r"The centre is $(<h>, <v>)$, so the gradient is $<dy> \div (<dx>)$, which is $<m>$.")),
        S("Gradient of the tangent", "What is the gradient of the tangent at $P$?", pm, [m, 1 / m, -m], T(r"The tangent is perpendicular to the radius, so the gradient is $<pm>$.")),
        S("Equation", "What is the equation of the tangent?", yeq(L), [yeq(m * (x - px) + py), yeq(pm * (x - h) + v), yeq(pm * x), yeq(pm * (x + px) + py)], T(r"The tangent passes through $(<px>, <py>)$ with gradient $<pm>$."))]


@q(CG, "Triangle cut off by a line", "easy")
def _():
    p, s = r(2, 9), r(2, 9)
    need(p != s)
    d = math.gcd(p, s)
    A, B, C, ar, L2 = s // d, p // d, p * s // d, Q(p * s, 2), p * p + s * s
    f, L = f"{'' if A == 1 else A}x + {'' if B == 1 else B}y", sqrt(L2)
    need((A, B) != (p, s))
    ok(A * p == C == B * s)
    I_ = lambda v, w: f"$({v}, 0)$ and $(0, {w})$"
    return T(r"The line $<f> = <C>$ crosses the $x$-axis at $A$ and the $y$-axis at $B$, and $O$ is the origin. Find the area of triangle $OAB$ and the length of $AB$."), [
        S("Intercepts", "What are the coordinates of $A$ and $B$, in that order?", I_(p, s), [I_(s, p), I_(A, B), I_(-p, -s), I_(C, C)], T(r"$y = 0$ gives $x = <p>$; $x = 0$ gives $y = <s>$.")),
        S("Area", "What is the area of triangle $OAB$?", ar, [p * s, Q(A * B, 2), p + s, ar + p], T(r"$\frac{1}{2} \times <p> \times <s> = <ar>$.")),
        S("Length AB", "What is the length of $AB$?", L, [p + s, sqrt(abs(p * p - s * s)), L2, sqrt(p + s)], T(r"$AB^2 = <p>^2 + <s>^2 = <L2>$."))]


@q(CG, "Line meeting a circle", "hard")
def _():
    R2, (p1, p2), h, v = c(25, 25, 50, 65, 85, 100), (0, 0), r(-3, 3), r(-3, 3)
    pts = [(i, j) for i in range(-10, 11) for j in range(-10, 11) if i * i + j * j == R2]
    p1, p2 = g.sample(pts, 2)
    need(p1[0] != p2[0] and p1[1] != p2[1])
    (ax, ay), (bx, by) = sorted([(p1[0] + h, p1[1] + v), (p2[0] + h, p2[1] + v)])
    m = Q(by - ay, bx - ax)
    need(m.q == 1)
    lin, L2 = sp.expand(m * (x - ax) + ay), (ax - bx) ** 2 + (ay - by) ** 2
    d2 = R2 - Q(L2, 4)
    need(d2 > 0)
    ok(all((X - h) ** 2 + (lin.subs(x, X) - v) ** 2 == R2 for X in (ax, bx)))
    ok(near(sqrt(d2), abs(m * h - v + lin.subs(x, 0)) / sqrt(m * m + 1)))
    cq, L = circ(h, v, R2), sqrt(L2)
    return T(r"The line $y = <lin>$ meets the circle <cq> at the points $A$ and $B$. Find the length of $AB$ and the shortest distance from the centre of the circle to the line."), [
        S("x-coordinates", "What are the $x$-coordinates of $A$ and $B$?", pair(ax, bx), [pair(-bx, -ax), pair(ax, bx + 1), pair(ax - 1, bx), pair(ax - h, bx - h)], T(r"Substitute $y = <lin>$ into the circle equation and solve the quadratic.")),
        S("Length", "What is the length of $AB$?", L, [bx - ax + abs(ay - by), L / 2, 2 * sqrt(R2), L2], T(r"The points are $(<ax>, <ay>)$ and $(<bx>, <by>)$, so $AB^2 = <L2>$.")),
        S("Shortest distance", "What is the shortest distance from the centre to the line?", sqrt(d2), [sqrt(R2), L / 2, d2, sqrt(R2 + Q(L2, 4))], T(r"The perpendicular from the centre meets $AB$ at its mid-point, so $d^2 = <R2> - \frac{1}{4} \times <L2> = <d2>$."))]


# ------------------------------------------------------------------ Circular measure
@q(CM, "Segment of a circle", "medium")
def _():
    R_, A = r(4, 12), r(8, 24) / 10
    sec, tri = R_**2 * A / 2, R_**2 * math.sin(A) / 2
    seg, ch, arc, hf = sec - tri, 2 * R_ * math.sin(A / 2), R_ * A, A / 2
    per = ch + arc
    ok(near(ch**2, 2 * R_**2 * (1 - math.cos(A))))
    ok(near(seg, 2 * mpmath.quad(lambda w: mpmath.sqrt(R_**2 - w * w), [R_ * math.cos(hf), R_]), 1e-5))
    return T(r"$OAB$ is a sector of a circle with centre $O$ and radius $<R_>$ cm. Angle $AOB$ is $<A>$ radians. Find the area and the perimeter of the region bounded by the chord $AB$ and the arc $AB$."), [
        S("Sector area", "What is the area of the sector?", U(sec, "cm2"), [U(2 * sec, "cm2"), U(arc, "cm2"), U(R_ * A * A / 2, "cm2"), U(tri, "cm2")], T(r"$\frac{1}{2} \times <R_>^2 \times <A>$.")),
        S("Region area", "What is the area of the region?", U(seg, "cm2"), [U(tri, "cm2"), U(sec + tri, "cm2"), U(sec - R_**2 * dsin(A) / 2, "cm2"), U(2 * seg, "cm2")], T(r"Subtract the area of the triangle, $\frac{1}{2} \times <R_>^2 \times \sin <A>$, with the calculator in radians.")),
        S("Perimeter", "What is the perimeter of the region?", U(per, "cm"), [U(arc + 2 * R_, "cm"), U(ch, "cm"), U(arc, "cm"), U(ch + 2 * R_, "cm")], T(r"The chord is $2 \times <R_> \times \sin <hf> = <ch>$ and the arc is $<arc>$, to 3 significant figures."))]


@q(CM, "Sector with a known perimeter", "easy")
def _():
    R_, A = r(3, 12), c(0.5, 0.8, 1.2, 1.5, 1.6, 2.5, 0.6, 1.4)
    P, ar, arc = f"{R_ * (2 + A):g}", R_**2 * A / 2, R_ * A
    Pv = float(P)
    ok(near(Pv - 2 * R_, arc) and near(ar, arc * R_ / 2))
    return T(r"A sector of a circle has radius $<R_>$ cm and perimeter $<P>$ cm. Find the angle of the sector in radians, and its area."), [
        S("Arc length", "What is the arc length?", U(arc, "cm"), [U(Pv - R_, "cm"), U(Pv, "cm"), U(Pv + 2 * R_, "cm")], T(r"Take away the two radii: $<P> - 2 \times <R_>$.")),
        S("Angle", "What is the angle of the sector?", U(A, "rad"), [U(Pv / R_, "rad"), U(1 / A, "rad"), U(A + 1, "rad"), U(A * 2, "rad")], T(r"Arc length divided by radius is $<A>$.")),
        S("Area", "What is the area of the sector?", U(ar, "cm2"), [U(2 * ar, "cm2"), U(arc / 2, "cm2"), U(R_ * Pv / 2, "cm2")], T(r"$\frac{1}{2} \times <R_>^2 \times <A>$."))]


@q(CM, "Region outside a sector", "hard")
def _():
    R_, A = r(2, 12), c(pi / 3, pi / 6, pi / 4)
    tl, ot, arc = R_ * tan(A), R_ / cos(A), R_ * A
    tri, sec = R_ * tl / 2, R_**2 * A / 2
    reg, per = sp.expand(tri - sec), sp.expand(tl + ot - R_ + arc)
    ok(near(math.hypot(R_, float(tl)), ot) and near(reg, area(sp.Float(R_) * tan(x) * 0 + R_**2 * (1 / cos(x) ** 2 - 1) / 2, 0, float(A))))
    return T(r"$OAB$ is a sector of a circle with centre $O$, radius $<R_>$ cm and angle $<A>$ radians. The tangent to the circle at $A$ meets $OB$ produced at $T$. Find the exact area and perimeter of the region bounded by $AT$, $TB$ and the arc $AB$."), [
        S("Length AT", "What is the length of $AT$ in cm?", tl, [R_ * sin(A), R_ / tan(A), ot, R_ * cos(A)], T(r"Angle $OAT$ is a right angle, so $AT = <R_> \tan <A> = <tl>$.")),
        S("Area", "What is the area of the region in cm$^2$?", reg, [sp.expand(2 * tri - sec), sec, sp.expand(tri - 2 * sec), sp.expand(tri + sec)], T(r"Triangle $OAT$ is $<tri>$ and the sector is $<sec>$.")),
        S("Perimeter", "What is the perimeter of the region in cm?", per, [sp.expand(per + R_), sp.expand(per - arc), sp.expand(per - tl), sp.expand(per + 2 * R_)], T(r"$AT = <tl>$, $TB = <ot> - <R_>$ and the arc is $<arc>$."))]


# ------------------------------------------------------------------ Trigonometry
@q(TR, "Equation in sine and cosine", "easy")
def _():
    A, B, s = r(2, 9), r(2, 9), c(1, -1)
    need(math.gcd(A, B) == 1)
    tv, al = Q(s * B, A), math.degrees(math.atan(B / A))
    sol, bad = [al, al + 180], [180 - al, 360 - al]
    if s < 0:
        sol, bad = bad, sol
    chk = roots_deg(lambda v: A * dsin(v) - s * B * dcos(v))
    ok(len(chk) == 2 and all(near(p, w, 1e-5) for p, w in zip(chk, sol)))
    sB, a1 = s * B, D1(al)
    return T(r"Solve the equation $<A>\sin\theta = <sB>\cos\theta$ for $0^\circ \leq \theta \leq 360^\circ$."), [
        S("Single ratio", r"What is the value of $\tan\theta$?", tv, [1 / tv, -tv, -1 / tv], T(r"Dividing both sides by $\cos\theta$ gives $<A>\tan\theta = <sB>$.")),
        S("Solutions", "What are the solutions?", degs(*sol), [degs(*bad), degs(al, 180 - al), degs(al, 360 - al)], T(r"The related acute angle is $<a1>^\circ$, and $\tan$ repeats every $180^\circ$."))]


@q(TR, "Quadratic in cosine", "medium")
def _():
    A, o = r(2, 5), c(2, 3, -2, -3)
    p = nz(-A + 1, A - 1)
    b_, c_ = A * o + p, -(p * o) - A      # A sin^2 + b cos + c = 0 is the same as (A cos - p)(cos - o) = 0
    need(b_ and c_ and math.gcd(A, p) == 1)
    s1 = math.degrees(math.acos(p / A))
    chk = roots_deg(lambda v: A * dsin(v) ** 2 + b_ * dcos(v) + c_)
    ok(len(chk) == 2 and near(chk[0], s1, 1e-5) and near(chk[1], 360 - s1, 1e-5))
    eq = lambda i, j: rf"${A}\cos^2\theta {sg(i, chr(92) + 'cos' + chr(92) + 'theta')} {sg(j)} = 0$" if i and j else ""
    root, a1, bt, ct = Q(p, A), D1(s1), sg(b_, r"\cos\theta"), sg(c_)
    good = eq(-b_, p * o)
    return T(r"Solve the equation $<A>\sin^2\theta <bt> <ct> = 0$ for $0^\circ \leq \theta \leq 360^\circ$."), [
        S("Equation in cosine", r"Which equation in $\cos\theta$ is equivalent?", good, [eq(b_, p * o), eq(-b_, -p * o), eq(-b_, c_), eq(b_, c_)], r"Replace $\sin^2\theta$ by $1 - \cos^2\theta$ and collect terms."),
        S("Usable value", r"Which value of $\cos\theta$ gives solutions?", root, [o, -root, root / 2, (root + 1) / 2], T(r"The quadratic gives $\cos\theta = <root>$ or $\cos\theta = <o>$, and the second is impossible.")),
        S("Solutions", "What are the solutions?", degs(s1, 360 - s1), [degs(s1, 180 + s1), degs(180 - s1, 180 + s1), degs(min(s1, 180 - s1), max(s1, 180 - s1))], T(r"One solution is $<a1>^\circ$, and the cosine graph is symmetrical about $180^\circ$."))]


@q(TR, "Exact values from one ratio", "easy", 12)
def _():
    o, ad, h = c((3, 4, 5), (5, 12, 13), (8, 15, 17), (7, 24, 25), (20, 21, 29), (9, 40, 41))
    if c(0, 1):
        o, ad = ad, o
    s, co, ta = Q(o, h), -Q(ad, h), -Q(o, ad)
    ok(s**2 + co**2 == 1 and s / co == ta)
    v = s + co
    return T(r"The angle $\theta$ is obtuse and $\sin\theta = <s>$. Find the exact values of $\cos\theta$, $\tan\theta$ and $\sin\theta + \cos\theta$."), [
        S("Value of cosine", r"What is the value of $\cos\theta$?", co, [-co, -s, 1 - s, ta], T(r"$\cos^2\theta = 1 - \sin^2\theta$, and cosine is negative for an obtuse angle.")),
        S("Value of tangent", r"What is the value of $\tan\theta$?", ta, [-ta, 1 / ta, s, co], T(r"Sine divided by cosine is $<ta>$.")),
        S("Sum", r"What is the value of $\sin\theta + \cos\theta$?", v, [s - co, -v, sp.Integer(1)], T(r"$<s> + (<co>) = <v>$."))]


@q(TR, "Features of a sine graph", "easy")
def _():
    A, B, C = r(2, 6), r(2, 5), nz(-4, 6)
    per, cs, hi, lo, X, nA = 2 * pi / B, sg(C), A + C, C - A, pi / (2 * B), -A
    vals = [A * math.sin(B * i / 500) + C for i in range(int(2 * math.pi / B * 500) + 2)]
    ok(abs(max(vals) - hi) < 1e-3 and abs(min(vals) - lo) < 1e-3 and near(A * sin(B * X) + C, hi))
    return T(r"The function f is defined by $f(x) = <A>\sin <B>x <cs>$ for all real $x$, where $x$ is in radians. Find the greatest and least values and the period of f, and the smallest positive $x$ for which $f(x)$ is greatest."), [
        S("Greatest and least", "What are the greatest and least values of f?", pair(hi, lo), [pair(A, nA), pair(A * B + C, C - A * B), pair(hi, -hi), pair(hi, C)], T(r"The sine lies between $-1$ and $1$.")),
        S("Period", "What is the period of f?", per, [2 * pi * B, pi / B, 2 * pi, 2 * pi / A], T(r"$2\pi \div <B> = <per>$.")),
        S("First maximum", "What is the smallest positive $x$ for a greatest value?", X, [pi / 2, pi / B, per, pi * B / 2], T(r"$<B>x = \frac{\pi}{2}$, so $x = <X>$."))]


@q(TR, "Sine of a multiple angle", "medium", 14)
def _():
    M_, s = c(3, 4, 5, 6, 7, 8, 9), c(1, -1)
    N = r(1, M_ - 1)
    need(math.gcd(M_, N) == 1)
    al, sN = math.degrees(math.asin(N / M_)), s * N
    two, oth = [al, 180 - al], [180 + al, 360 - al]
    if s < 0:
        two, oth = oth, two
    sol, a1 = [w / 2 for w in two], D1(al)
    chk = roots_deg(lambda w: M_ * dsin(2 * w) - sN, 0, 180)
    ok(len(chk) == 2 and all(near(p, w, 1e-5) for p, w in zip(chk, sol)))
    return T(r"Solve the equation $<M_>\sin 2\theta = <sN>$ for $0^\circ \leq \theta \leq 180^\circ$."), [
        S("Values of the double angle", r"Which values of $2\theta$ are needed?", degs(*two), [degs(*oth), degs(al, 180 + al), degs(al, 360 - al)], T(r"$2\theta$ goes from $0^\circ$ to $360^\circ$, and the related acute angle is $<a1>^\circ$.")),
        S("Solutions", r"What are the values of $\theta$?", degs(*sol), [degs(*two), degs(al / 2, 180 - al / 2), degs(al / 2, al / 2 + 90)], "Halve each value of the double angle.")]


# ------------------------------------------------------------------ Series
@q(SE, "Arithmetic progression and a sum", "easy")
def _():
    A, d, m, N = nz(-9, 20), nz(-6, 7), r(5, 12), r(15, 40)
    um, tN, SN, m1, N1 = A + (m - 1) * d, A + (N - 1) * d, sum(A + i * d for i in range(N)), m - 1, N - 1
    f = lambda last: Q(N * (A + last), 2)
    ok(f(tN) == SN)
    return T(r"The first term of an arithmetic progression is $<A>$ and the term numbered $<m>$ is $<um>$. Find the common difference, the term numbered $<N>$ and the sum of the first $<N>$ terms."), [
        S("Common difference", "What is the common difference?", d, [-d, Q(um - A, m), Q(um + A, m - 1), d + 1], T(r"$<A> + <m1>d = <um>$, so $d = <d>$.")),
        S("Term", T("What is the term numbered $<N>$?"), tN, [tN + d, tN - d, N1 * d, tN + A], T(r"$<A> + <N1> \times (<d>) = <tN>$.")),
        S("Sum", T("What is the sum of the first $<N>$ terms?"), SN, [2 * SN, f(tN + d), SN - tN, f(tN - d)], T(r"$\frac{<N>}{2}(<A> + (<tN>)) = <SN>$."))]


@q(SE, "How many terms are needed", "hard")
def _():
    A, d, N = r(2, 12), r(2, 7), r(12, 30)
    Sn = lambda i: i * (2 * A + (i - 1) * d) // 2
    need(Sn(N) - Sn(N - 1) > 3)
    G_ = r(Sn(N - 1) + 1, Sn(N) - 2)
    ok(next(i for i in range(1, 200) if Sn(i) > G_) == N)
    s, w, A2 = 2 * A - d, 2 * G_, 2 * A
    need(s not in (0, A2) and A != d)
    iq = lambda s_, w_, o: f"${tex(d * n**2 + s_ * n)} {o} {w_}$"
    disc = math.sqrt(s * s + 4 * d * w)
    root = (disc - s) / (2 * d)
    return T(r"An arithmetic progression has first term $<A>$ and common difference $<d>$. Find the least number of terms whose sum is greater than $<G_>$."), [
        S("Inequality", "Which inequality must $n$ satisfy?", iq(s, w, ">"), [iq(A2, w, ">"), iq(s, G_, ">"), iq(s, w, "<"), iq(A - d, w, ">")], T(r"$\frac{n}{2}(<A2> + (n - 1) \times <d>) > <G_>$; double it and collect terms.")),
        S("Critical value", "What is the positive critical value of $n$?", U(root), [U(root + 1), U(root * 2), U((disc + s) / (2 * d)), U(root / 2)], T(r"The quadratic formula gives $n = <root>$, to 3 significant figures.")),
        S("Least number", "What is the least number of terms?", N, [N - 1, N + 1, 2 * N], T(r"$n$ is a whole number greater than the critical value, so $n = <N>$."))]


@q(SE, "Geometric progression and sum to infinity", "medium")
def _():
    rr = c(Q(1, 2), Q(2, 3), Q(3, 4), Q(1, 3), Q(3, 5), Q(2, 5), Q(-1, 2), Q(-2, 3), Q(1, 4), Q(4, 5), Q(-1, 3))
    A = c(12, 18, 24, 36, 48, 60, 81, 54, 90, 100, 120, 64, 32)
    u2, u3, u4, Si = A * rr, A * rr**2, A * rr**3, A / (1 - rr)
    need(u3.q == 1)
    ok(near(sum(float(A * rr**i) for i in range(400)), Si))
    return T(r"The first and second terms of a geometric progression are $<A>$ and $<u2>$. Find the common ratio, the fourth term and the sum to infinity."), [
        S("Common ratio", "What is the common ratio?", rr, [1 / rr, u2 - A, -rr, 1 - rr], T(r"Second term divided by first term: $<u2> \div <A> = <rr>$.")),
        S("Fourth term", "What is the fourth term?", u4, [u3, u4 * rr, 4 * u2, A + 3 * (u2 - A)], T(r"$<A> \times \left(<rr>\right)^3 = <u4>$.")),
        S("Sum to infinity", "What is the sum to infinity?", Si, [A / (1 + rr), u2 / (1 - rr), A / rr, A * (1 - rr)], T(r"$<A> \div \left(1 - \left(<rr>\right)\right) = <Si>$."))]


@q(SE, "Progressions that share terms", "hard", 14)
def _():
    d, p, s = nz(-8, 8), r(2, 5), r(3, 12)
    need(s > p and s != 2 * p)
    A = Q(p * p * d, s - 2 * p)
    need(A.q == 1 and abs(A) < 100 and A + p * d != 0)
    u2 = A + p * d
    rr = u2 / A
    need(0 < abs(rr) < 1)
    ok(u2**2 == A * (A + s * d) and rr == (A + s * d) / u2)
    Si, i2, i3 = A / (1 - rr), p + 1, s + 1
    return T(r"An arithmetic progression has first term $<A>$ and common difference $d$, where $d \neq 0$. Its terms numbered $1$, $<i2>$ and $<i3>$ are the first three terms of a geometric progression. Find $d$, the common ratio, and the sum to infinity of the geometric progression."), [
        S("Equation for d", "Which equation must $d$ satisfy?", T(r"$(<A> + <p>d)^2 = <A>(<A> + <s>d)$"), [T(r"$(<A> + <i2>d)^2 = <A>(<A> + <i3>d)$"), T(r"$2(<A> + <p>d) = <A> + (<A> + <s>d)$"), T(r"$<A>(<A> + <p>d) = (<A> + <s>d)^2$")], "In a geometric progression, the square of the middle term equals the product of the terms on each side."),
        S("Value of d", "What is the value of $d$?", d, [-d, 2 * d, Q(d, 2), d + 1], T(r"Expand and divide by $d$, which is not zero, to get $d = <d>$.")),
        S("Common ratio", "What is the common ratio?", rr, [1 / rr, -rr, 1 - rr, rr / 2], T(r"The first two terms are $<A>$ and $<u2>$, so the ratio is $<rr>$.")),
        S("Sum to infinity", "What is the sum to infinity?", Si, [A / (1 + rr), A / rr, A * (1 - rr), Si + A], T(r"$<A> \div \left(1 - \left(<rr>\right)\right) = <Si>$."))]


@q(SE, "One coefficient in a binomial expansion", "easy")
def _():
    N, A, B, m = r(5, 8), r(1, 3), c(-4, -3, -2, 2, 3, 4), r(2, 3)
    C_, nm, ee = math.comb(N, m), N - m, f"{A} {sg(B, 'x')}"
    v = C_ * A**nm * B**m
    ok(sp.Poly((A + B * x) ** N, x).coeff_monomial(x**m) == v)
    bc = lambda i, j: rf"$\binom{{{i}}}{{{j}}} = {math.comb(i, j)}$"
    return T(r"Find the coefficient of $x^<m>$ in the expansion of $(<ee>)^<N>$."), [
        S("Binomial coefficient", "Which binomial coefficient is needed, and what is its value?", bc(N, m), [bc(N, m + 1) if m + 1 != nm else "", bc(N, m - 1), bc(N + 1, m), bc(N - 1, m)], T(r"The term in $x^<m>$ takes the second term from $<m>$ of the $<N>$ brackets.")),
        S("Coefficient", T(r"What is the coefficient of $x^<m>$?"), v, [C_ * A**nm * B, -v, C_ * B**m, C_ * A**m * B**m, 2 * v], T(r"$<C_> \times <A>^{<nm>} \times (<B>)^<m> = <v>$."))]


@q(SE, "Term independent of x", "medium")
def _():
    A, B, (N, p, s) = r(1, 3), nz(-3, 3), c((6, 2, 1), (9, 2, 1), (6, 1, 1), (8, 1, 1), (8, 3, 1), (5, 2, 3), (6, 1, 2), (9, 1, 2), (5, 3, 2))
    m = N * p // (p + s)
    need(m * (p + s) == N * p)
    Cc, nm, aB, sgn = math.comb(N, m), N - m, abs(B), "+" if B > 0 else "-"
    v = Cc * A**nm * B**m
    ok(sp.Poly(sp.expand((A * x ** (p + s) + B) ** N), x).coeff_monomial(x ** (s * N)) == v)
    tm, xs = tex(A * x**p), tex(x**s)
    return T(r"Find the term independent of $x$ in the expansion of $\left(<tm> <sgn> \frac{<aB>}{<xs>}\right)^{<N>}$."), [
        S("Choosing the term", "How many times is the second term in the bracket used?", m, [nm, m - 1, m + 1, N], T(r"With $r$ uses the power of $x$ is $<p>(<N> - r) - <s>r$, which is zero when $r = <m>$.")),
        S("Term", "What is the term independent of $x$?", v, [-v, Cc, math.comb(N, m - 1) * A ** (nm + 1) * B ** (m - 1), 2 * v], T(r"$\binom{<N>}{<m>} \times <A>^{<nm>} \times (<B>)^{<m>} = <v>$."))]


@q(SE, "Product with a binomial expansion", "hard")
def _():
    N, B, p, s = r(4, 7), nz(-3, 3), r(2, 5), nz(-4, 4)
    c1, c2 = N * B, math.comb(N, 2) * B * B
    v = p * c2 + s * c1
    need(v != 0)
    ok(sp.Poly((p + s * x) * (1 + B * x) ** N, x).coeff_monomial(x**2) == v)
    ee, br = f"1 {sg(B, 'x')}", f"{p} {sg(s, 'x')}"
    f3 = lambda i, j: f"$1 {sg(i, 'x')} {sg(j, 'x^2')}$"
    return T(r"Find the first three terms in the expansion of $(<ee>)^<N>$ in ascending powers of $x$. Hence find the coefficient of $x^2$ in the expansion of $(<br>)(<ee>)^<N>$."), [
        S("First three terms", "What are the first three terms?", f3(c1, c2), [f3(-c1, c2), f3(c1, 2 * c2), f3(c1, -c2)], T(r"$1 + <N>(<B>x) + \binom{<N>}{2}(<B>x)^2$.")),
        S("Coefficient", T(r"What is the coefficient of $x^2$ in $(<br>)(<ee>)^<N>$?"), v, [p * c2, p * c2 - s * c1, c2 + s * c1, p * c1 + s * c2, s * c2], T(r"$<p> \times <c2> + (<s>) \times (<c1>) = <v>$."))]


# ------------------------------------------------------------------ Differentiation
@q(DI, "Tangent to a curve with a fractional term", "easy")
def _():
    A, X = r(1, 4), r(1, 3)
    B = r(1, 8) * X * X * c(1, 2)
    f = A * x**2 + B / x
    d = sp.diff(f, x)
    m, Y = d.subs(x, X), f.subs(x, X)
    need(m != 0 and m.q == 1 and Y != m)
    ok(near(slope(f, X), m, 1e-4))
    return T(r"A curve has equation $y = <f>$ for $x > 0$. Find the equation of the tangent to the curve at the point where $x = <X>$."), [
        S("Derivative", r"What is $\frac{dy}{dx}$?", d, [2 * A * x + B / x**2, 2 * A * x + B, 2 * A * x - B / x, A * x - B / x**2], T(r"Write the fraction as $<B>x^{-1}$ and differentiate term by term.")),
        S("Gradient", T(r"What is the gradient at $x = <X>$?"), m, [2 * A * X + Q(B, X * X), Y, -1 / m, 2 * A * X], T(r"Substituting $x = <X>$ gives $<m>$.")),
        S("Equation", "What is the equation of the tangent?", yeq(m * (x - X) + Y), [yeq(m * (x - X)), yeq(-(x - X) / m + Y), yeq(m * x + Y), yeq(m * (x + X) + Y)], T(r"The tangent passes through $(<X>, <Y>)$ with gradient $<m>$."))]


@q(DI, "Normal to a curve", "medium")
def _():
    A, B, X, K = r(1, 3), nz(-6, 6), nz(-2, 3), nz(-6, 6)
    f = A * x**3 + B * x + K
    d = sp.diff(f, x)
    m, Y = d.subs(x, X), f.subs(x, X)
    need(abs(m) > 1 and abs(m) < 40 and Y != m)
    nm = -1 / m
    ok(near(slope(f, X) * float(nm), -1, 1e-4))
    L = nm * (x - X) + Y
    return T(r"A curve has equation $y = <f>$. Find the equation of the normal to the curve at the point where $x = <X>$."), [
        S("Gradient of the curve", T("What is the gradient of the curve at $x = <X>$?"), m, [Y, -m, m - B, m + 1], T(r"$\frac{dy}{dx} = <d>$, which is $<m>$ at $x = <X>$.")),
        S("Gradient of the normal", "What is the gradient of the normal?", nm, [m, -m, 1 / m], T(r"The product of the two gradients is $-1$.")),
        S("Equation", "What is the equation of the normal?", yeq(L), [yeq(m * (x - X) + Y), yeq((x - X) / m + Y), yeq(nm * (x + X) + Y), yeq(L + 1)], T(r"The normal passes through $(<X>, <Y>)$ with gradient $<nm>$."))]


def cubic():
    p, s, A = r(-4, 1), r(2, 5), c(3, 6)
    f = sp.expand(sp.integrate(A * (x - p) * (x - s), x)) + nz(-8, 12)
    need(all(v.q == 1 for v in sp.Poly(f, x).all_coeffs()) and p and p + s)
    return p, s, f, sp.diff(f, x)


@q(DI, "Stationary points of a cubic", "medium")
def _():
    p, s, f, d = cubic()
    d2 = sp.diff(d, x)
    yp, ys, v, vn, K = f.subs(x, p), f.subs(x, s), d2.subs(x, s), d2.subs(x, p), f.subs(x, 0)
    ok(sorted(sp.solve(d, x)) == [p, s] and all(f.subs(x, p) > f.subs(x, p + e) and f.subs(x, s) < f.subs(x, s + e) for e in (Q(1, 9), -Q(1, 9))))
    two = lambda i, j: f"$({p}, {tex(i)})$ and $({s}, {tex(j)})$"
    return T(r"A curve has equation $y = <f>$. Find the coordinates of the stationary points and determine the nature of each."), [
        S("x-coordinates", "What are the $x$-coordinates of the stationary points?", pair(p, s), [pair(-s, -p), pair(p, -s), pair(-p, s)], T(r"$<d> = 0$ gives $x = <p>$ and $x = <s>$.")),
        S("Coordinates", "What are the coordinates of the stationary points?", two(yp, ys), [two(ys, yp), two(0, 0), two(vn, v), two(yp - K, ys - K)], T(r"Substituting into the curve gives $y = <yp>$ and $y = <ys>$.")),
        S("Second derivative", T(r"What is $\frac{d^2y}{dx^2}$ at $x = <s>$?"), v, [vn, ys, 2 * v, v + 6], T(r"$\frac{d^2y}{dx^2} = <d2>$, which is $<v>$.")),
        S("Nature", "Which statement is correct?", T(r"Maximum at $x = <p>$, minimum at $x = <s>$"), [T(r"Minimum at $x = <p>$, maximum at $x = <s>$"), "Both points are maximum points", "Both points are minimum points"], T(r"The second derivative is $<vn>$ (negative) at $x = <p>$ and $<v>$ (positive) at $x = <s>$."))]


@q(DI, "Chain rule and a gradient", "easy")
def _():
    A, B, N, X = r(2, 5), nz(-9, 9), r(3, 5), r(1, 3)
    base = A * X + B
    need(1 < abs(base) <= 3)
    f = (A * x + B) ** N
    d, N1 = N * A * (A * x + B) ** (N - 1), N - 1
    m = d.subs(x, X)
    ok(near(slope(f, X), m, 1e-4))
    return T(r"A curve has equation $y = <f>$. Find the gradient of the curve at the point where $x = <X>$."), [
        S("Derivative", r"What is $\frac{dy}{dx}$?", d, [N * (A * x + B) ** N1, N * A * (A * x + B) ** N, A * (A * x + B) ** N1, N1 * A * (A * x + B) ** N1], T(r"Bring down the power $<N>$, reduce it by one, and multiply by the derivative of the bracket, $<A>$.")),
        S("Gradient", T(r"What is the gradient at $x = <X>$?"), m, [m / A, f.subs(x, X), -m, m / N], T(r"The bracket is $<base>$ at $x = <X>$, so the gradient is $<m>$."))]


@q(DI, "Connected rates of change", "medium")
def _():
    A, B, X, rt = r(1, 4), nz(-5, 6), r(1, 5), c(0.1, 0.2, 0.3, 0.4, 0.5, 0.02, 0.05, 0.06)
    f = A * x**2 + B * x
    d, m, Y = 2 * A * x + B, 2 * A * X + B, A * X * X + B * X
    need(m and Y and m != Y)
    v, h = m * rt, 1e-6
    ok(near(float(f.subs(x, X + rt * h) - f.subs(x, X - rt * h)) / (2 * h), v, 1e-4))
    return T(r"A point moves along the curve $y = <f>$ so that its $x$-coordinate increases at a constant rate of $<rt>$ units per second. Find the rate of change of the $y$-coordinate when $x = <X>$."), [
        S("Gradient", T(r"What is $\frac{dy}{dx}$ when $x = <X>$?"), m, [Y, m - B, A * X + B, m + 1], T(r"$\frac{dy}{dx} = <d>$, which is $<m>$.")),
        S("Method", r"Which product gives $\frac{dy}{dt}$?", r"$\frac{dy}{dx} \times \frac{dx}{dt}$", [r"$\frac{dx}{dy} \times \frac{dx}{dt}$", r"$\frac{dy}{dx} \times \frac{dt}{dx}$", r"$\frac{dx}{dy} \times \frac{dt}{dx}$"], "The chain rule links the two rates."),
        S("Rate", "What is the rate of change of the $y$-coordinate, in units per second?", U(v), [U(m / rt), U(rt / m), U(-v), U(Y * rt)], T(r"$<m> \times <rt> = <v>$."))]


@q(DI, "Decreasing function", "medium")
def _():
    p, s, f, d = cubic()
    ok(d.subs(x, Q(p + s, 2)) < 0 and d.subs(x, p) == 0 == d.subs(x, s) and d.subs(x, s + 1) > 0)
    K = f.subs(x, 0)
    return T(r"The function f is defined by $f(x) = <f>$ for all real $x$. Find the set of values of $x$ for which f is a decreasing function."), [
        S("Derivative", "What is $f'(x)$?", d, [d + K, sp.expand(d - d.coeff(x, 1) * x / 2), sp.expand(d - d.coeff(x, 0)), sp.expand(d + d.coeff(x, 2) * x**2)], "Differentiate term by term; the constant disappears."),
        S("Critical values", "What are the critical values of $x$?", pair(p, s), [pair(-s, -p), pair(p, -s), pair(-p, s)], T(r"$<d> = 0$ gives $x = <p>$ and $x = <s>$.")),
        S("Set of values", "For which values of $x$ is f decreasing?", T("$<p> < x < <s>$"), [T(r"$x < <p>$ or $x > <s>$"), T("$x < <s>$"), T("$x > <p>$")], "f is decreasing where $f'(x) < 0$, which is between the critical values.")]


@q(DI, "Largest volume of an open box", "hard", 10)
def _():
    X = r(1, 10)
    L, hf = 6 * X, 3 * X
    V = sp.expand(x * (L - 2 * x) ** 2)
    d, Vm, bs = sp.diff(V, x), X * (L - 2 * X) ** 2, L - 2 * X
    ok(all(V.subs(x, Q(hf * i, 200)) <= Vm for i in range(201)))
    return T(r"A square sheet of card has sides of length $<L>$ cm. A square of side $x$ cm is cut from each corner and the sides are folded up to make an open box. Find the greatest possible volume of the box."), [
        S("Volume", "What is the volume of the box in cm$^3$, in terms of $x$?", V, [sp.expand(x * (L - x) ** 2), sp.expand(x**2 * (L - 2 * x)), sp.expand(x * (L + 2 * x) ** 2)], T(r"The base has side $<L> - 2x$ and the height is $x$.")),
        S("Derivative", r"What is $\frac{dV}{dx}$?", d, [sp.expand(d + L * x), sp.expand(d - L * L), sp.expand((L - 2 * x) ** 2)], "Differentiate term by term."),
        S("Value of x", "Which value of $x$ gives the greatest volume?", X, [hf, Q(L, 4), 2 * X, X + 1], T(r"$<d> = 0$ gives $x = <X>$ or $x = <hf>$, and $x = <hf>$ leaves no box.")),
        S("Greatest volume", "What is the greatest volume in cm$^3$?", Vm, [X * (L - X) ** 2, X**2 * bs, V.subs(x, Q(L, 4)), Vm * 2], T(r"$<X> \times <bs>^2 = <Vm>$."))]


# ------------------------------------------------------------------ Integration
@q(IN, "Curve through a given point", "easy")
def _():
    A, B, X, Y, w = r(1, 4), nz(-5, 6), nz(-2, 3), nz(-6, 12), r(1, 3)
    d, F0 = 3 * A * x**2 + 2 * B * x, A * x**3 + B * x**2
    F1, X2 = F0.subs(x, X), X + w
    K = Y - F1
    need(K != 0)
    f = F0 + K
    v = f.subs(x, X2)
    ok(sp.diff(f, x) == d and near(Y + area(d, X, X2), v))
    ic = lambda e: f"${tex(e)} + c$"
    return T(r"A curve is such that $\frac{dy}{dx} = <d>$ and it passes through the point $(<X>, <Y>)$. Find the equation of the curve, and the value of $y$ when $x = <X2>$."), [
        S("Integration", "What is the general expression for $y$?", ic(F0), [ic(sp.diff(d, x)), ic(3 * A * x**3 + 2 * B * x**2), ic(A * x**3 + 2 * B * x**2), ic(A * x**3 + B * x)], "Raise each power by one and divide by the new power."),
        S("Constant", "What is the value of the constant of integration?", K, [Y + F1, -K, Y, K + 1], T(r"$<Y> = <F1> + c$, so $c = <K>$.")),
        S("Value of y", T("What is the value of $y$ when $x = <X2>$?"), v, [v - K, v - 2 * K, d.subs(x, X2), v + 1], T(r"$y = <f>$, which is $<v>$ at $x = <X2>$."))]


@q(IN, "Definite integral of a power of a bracket", "medium", 20)
def _():
    A, N, lo, hi, B = r(2, 5), c(sp.Integer(2), sp.Integer(3), Q(1, 2), Q(-1, 2)), r(0, 2), r(1, 8), nz(-3, 9)
    need(lo < hi)
    p, s = A * lo + B, A * hi + B
    need(p > 0 and s <= (9 if N.q == 1 else 64))
    if N.q == 2:
        need(sqrt(p).is_integer and sqrt(s).is_integer)
    f, M1 = (A * x + B) ** N, N + 1
    F_ = (A * x + B) ** M1 / (A * M1)
    v = F_.subs(x, hi) - F_.subs(x, lo)
    ok(near(area(f, lo, hi), v))
    return T(r"Find the exact value of $\int_{<lo>}^{<hi>} <f>\,dx$."), [
        S("Integration", "Which expression is the integral, before the limits are used?", F_, [(A * x + B) ** M1 / M1, A * (A * x + B) ** M1 / M1, N * A * (A * x + B) ** (N - 1), (A * x + B) ** M1 / A], T(r"Raise the power to $<M1>$, then divide by $<M1>$ and by $<A>$.")),
        S("Value", "What is the value of the integral?", v, [v * A, F_.subs(x, hi), v * M1, F_.subs(x, hi) + F_.subs(x, lo), v * A * A], T(r"Upper limit minus lower limit gives $<v>$."))]


@q(IN, "Area between a curve and a line", "hard")
def _():
    p, s, m, h = nz(-3, 1), r(2, 5), nz(-3, 4), nz(0, 9)
    lin = m * x + h
    crv = sp.expand(-(x - p) * (x - s) + lin)
    d, v = sp.expand(crv - lin), Q((s - p) ** 3, 6)
    need(p + s and p * s != h)
    ok(near(area(d, p, s), v))
    return T(r"The curve $y = <crv>$ and the line $y = <lin>$ intersect at two points. Find the area of the region enclosed by the curve and the line."), [
        S("Limits", "What are the $x$-coordinates of the points of intersection?", pair(p, s), [pair(-s, -p), pair(p, -s), pair(-p, s)], T(r"$<d> = 0$ gives $x = <p>$ and $x = <s>$.")),
        S("Function to integrate", "Which function is integrated to give the area?", d, [-d, sp.expand(crv + lin), crv], "The curve is above the line, so it is the curve minus the line."),
        S("Area", "What is the area of the region?", v, [2 * v, Q((s - p) ** 2, 2), v + (s - p), v / 2], T(r"$\int_{<p>}^{<s>} \left(<d>\right)\,dx = <v>$."))]


@q(IN, "Volume of revolution", "medium")
def _():
    A, B, lo, hi = r(1, 4), r(1, 9), r(0, 2), r(2, 6)
    need(lo < hi)
    sq = A * x + B
    I_, v0 = sp.integrate(sq, x), sp.integrate(sq, (x, lo, hi))
    V = pi * v0
    ok(near(area(pi * sqrt(sq) ** 2, lo, hi), V))
    w = lambda pre, e: rf"${pre}\int_{{{lo}}}^{{{hi}}} {e}\,dx$"
    return T(r"The region bounded by the curve $y = \sqrt{<sq>}$, the $x$-axis and the lines $x = <lo>$ and $x = <hi>$ is rotated through $360^\circ$ about the $x$-axis. Find the exact volume of the solid formed."), [
        S("Method", "Which calculation gives the volume?", w(r"\pi", f"({tex(sq)})"), [w(r"\pi", rf"\sqrt{{{tex(sq)}}}"), w(r"\pi", f"({tex(sq)})^2"), w(r"2\pi", f"({tex(sq)})")], T(r"Integrate $\pi y^2$, where $y^2 = <sq>$.")),
        S("Integral", T(r"What is $\int (<sq>)\,dx$, leaving out the constant?"), I_, [A * x**2 + B * x, A * x**2 / 2 + B, sp.Integer(A), sq**2], "Raise each power by one and divide by the new power."),
        S("Volume", "What is the volume?", V, [v0, 2 * V, V / 2, V + pi], T(r"The limits give $<v0>$, which is then multiplied by $\pi$."))]


@q(IN, "Improper integral", "medium")
def _():
    A, N, lo = r(1, 12), r(2, 4), r(1, 4)
    N1 = N - 1
    f, F_, v = A / x**N, -Q(A, N1) / x**N1, Q(A, N1 * lo**N1)
    ok(near(mpmath.quad(lambda w: A / w**N, [lo, mpmath.inf]), v))
    return T(r"Find the value of $\int_{<lo>}^{\infty} <f>\,dx$."), [
        S("Integration", "Which expression is the integral, before the limits are used?", F_, [-F_, -N * A / x ** (N + 1), -Q(A, N + 1) / x ** (N + 1), -A * N1 * 2 / x**N1], T(r"Write it as $<A>x^{-<N>}$, raise the power by one and divide by $-<N1>$.")),
        S("Value", "What is the value of the integral?", v, [-v, Q(A, lo**N), Q(A, N * lo**N), v * 2, v + 1], T(r"As $x$ tends to infinity the expression tends to $0$, so only the lower limit matters and the value is $<v>$."))]


@q(IN, "Area under a quadratic curve", "easy")
def _():
    p, s, A = nz(-4, 1), r(2, 5), r(1, 3)
    need(p + s)
    f, v = sp.expand(-A * (x - p) * (x - s)), Q(A * (s - p) ** 3, 6)
    I_ = sp.integrate(f, x)
    ok(near(area(f, p, s), v))
    return T(r"The curve $y = <f>$ crosses the $x$-axis at two points. Find the area of the region enclosed by the curve and the $x$-axis."), [
        S("Crossing points", "Where does the curve cross the $x$-axis?", pair(f"x = {p}", f"x = {s}"), [pair(f"x = {-s}", f"x = {-p}"), pair(f"x = {p}", f"x = {-s}"), pair(f"x = {-p}", f"x = {s}")], T(r"$<f> = 0$ gives $x = <p>$ and $x = <s>$.")),
        S("Integral", "Which expression is the integral, before the limits are used?", I_, [sp.diff(f, x), sp.expand(x * f), sp.expand(-I_)], "Raise each power by one and divide by the new power."),
        S("Area", "What is the area of the region?", v, [2 * v, v / 2, I_.subs(x, s) + I_.subs(x, p), v + 1], T(r"Substituting the limits $<p>$ and $<s>$ gives $<v>$."))]
