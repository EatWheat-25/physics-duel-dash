"""Mechanics templates (Cambridge 9709, g = 10). See lib.py for the helpers."""
from lib import *

KN, FO, NL, EN, MO = ("M1: Kinematics of motion in a straight line", "M1: Forces and equilibrium", "M1: Newton's laws of motion",
                      "M1: Energy, work and power", "M1: Momentum")


def simulate(acc, u0, secs, n_=4000):
    """Distance and speed after secs seconds, by stepping (midpoint rule)."""
    h, v, s_ = secs / n_, u0, 0.0
    for i in range(n_):
        a_ = acc((i + 0.5) * h)
        s_ += v * h + a_ * h * h / 2
        v += a_ * h
    return s_, v


# ------------------------------------------------------------------ Kinematics
@q(KN, "Three stages on a velocity-time graph", "easy")
def _():
    a1, t1, t2, t3 = c(0.5, 0.8, 1.2, 1.5, 2.0, 2.5), r(4, 12), r(10, 60), r(4, 16)
    V = a1 * t1
    need(V == int(V) and t1 != t3)
    V = int(V)
    D, a3 = V * (t1 + t2 + t3 + t2) / 2, V / t3
    s1, v1 = simulate(lambda w: a1, 0, t1)
    s3, v3 = simulate(lambda w: -a3, v1, t3)
    ok(near(s1 + V * t2 + s3, D) and abs(v3) < 1e-6)
    tt = t1 + t2 + t3
    return T(r"A cyclist starts from rest and accelerates at $<a1>\,\text{m s}^{-2}$ for $<t1>$ s, then travels at constant speed for $<t2>$ s, and finally decelerates uniformly to rest in $<t3>$ s. Find the greatest speed, the total distance travelled and the deceleration."), [
        S("Greatest speed", "What is the greatest speed?", U(V, "m/s"), [U(V / 2, "m/s"), U(a1 * t1 * t1 / 2, "m/s"), U(t1 / a1, "m/s"), U(V + a1, "m/s")], T(r"$<a1> \times <t1> = <V>$.")),
        S("Distance", "What is the total distance?", U(D, "m"), [U(V * tt, "m"), U(V * t2, "m"), U(V * tt / 2, "m"), U(D + V * t2, "m")], T(r"The area of the trapezium is $\frac{1}{2}(<t2> + <tt>) \times <V>$.")),
        S("Deceleration", "What is the deceleration?", U(a3, "m/s2"), [U(t3 / V, "m/s2"), U(V / tt, "m/s2"), U(V * t3 / 2, "m/s2"), U(a3 / 2, "m/s2")], T(r"$<V> \div <t3>$."))]


@q(KN, "Ball thrown upwards from a height", "easy")
def _():
    v0, tf = r(4, 25), r(2, 8)
    H = 5 * tf * tf - v0 * tf
    need(5 < H < 120)
    tu, up = v0 / 10, v0 * v0 / 20
    vf = 10 * tf - v0
    s_, v = simulate(lambda w: -10, v0, tf)
    ok(near(s_, -H) and near(v, -vf))
    gh = H + up
    return T(r"A ball is thrown vertically upwards with speed $<v0>\,\text{m s}^{-1}$ from the top of a building $<H>$ m high, and later hits the ground. Find the greatest height of the ball above the ground, the time taken to reach the ground, and the speed with which the ball hits the ground."), [
        S("Greatest height", "What is the greatest height above the ground?", U(gh, "m"), [U(up, "m"), U(H + 2 * up, "m"), U(H + v0 * tu, "m"), U(abs(H - up) or H, "m"), U(H + v0, "m")], T(r"The ball rises $<v0>^2 \div 20 = <up>$ m above the top of the building.")),
        S("Time", "How long does the ball take to reach the ground?", U(tf, "s"), [U(2 * tu, "s"), U(math.sqrt(H / 5), "s"), U(tf - tu, "s"), U(tf + tu, "s")], T(r"$-<H> = <v0>t - 5t^2$ has positive root $t = <tf>$.")),
        S("Final speed", "With what speed does it hit the ground?", U(vf, "m/s"), [U(v0, "m/s"), U(10 * tf, "m/s"), U(10 * tf + v0, "m/s"), U(math.sqrt(20 * H), "m/s")], T(r"$<v0> - 10 \times <tf> = -<vf>$."))]


@q(KN, "Two distances in equal motion", "medium")
def _():
    u0, a_, t1, t2 = r(2, 12), c(0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0), r(2, 6), r(2, 6)
    s1 = u0 * t1 + a_ * t1 * t1 / 2
    s2 = u0 * t2 + a_ * t1 * t2 + a_ * t2 * t2 / 2
    need(s1 == int(s1) and s2 == int(s2))
    A, B = int(s1), int(s2)
    tt, vC, tot = t1 + t2, u0 + a_ * (t1 + t2), int(s1 + s2)
    ok(near(simulate(lambda w: a_, u0, tt)[0], A + B))
    h1 = f"{t1 * t1 / 2:g}"
    h2 = f"{tt * tt / 2:g}"
    eq = lambda i, j, k_, l, m, n_: f"${i} = {j}u + {k_}a$ and ${l} = {m}u + {n_}a$"
    return T(r"A particle moves in a straight line with constant acceleration. It passes the points $A$, $B$ and $C$, in that order. It takes $<t1>$ s to travel from $A$ to $B$, a distance of $<A>$ m, and a further $<t2>$ s to travel from $B$ to $C$, a distance of $<B>$ m. Find the speed at $A$, the acceleration, and the speed at $C$."), [
        S("Equations", "With speed $u$ at $A$ and acceleration $a$, which pair of equations is correct?", eq(A, t1, h1, tot, tt, h2), [eq(A, t1, h1, B, t2, f"{t2 * t2 / 2:g}"), eq(A, t1, t1 * t1, tot, tt, tt * tt), eq(A, t1, h1, B, tt, h2)], T(r"Use the motion from $A$ to $B$ ($<t1>$ s) and from $A$ to $C$ ($<tt>$ s, $<tot>$ m).")),
        S("Acceleration", "What is the acceleration?", U(a_, "m/s2"), [U(2 * a_, "m/s2"), U(a_ / 2, "m/s2"), U(abs(B / t2 - A / t1) / tt or 9, "m/s2"), U(a_ + 1, "m/s2")], "Solve the two equations together."),
        S("Speed at A", "What is the speed at $A$?", U(u0, "m/s"), [U(A / t1, "m/s"), U(u0 + a_, "m/s"), U(u0 + a_ * t1, "m/s"), U(u0 * 2, "m/s")], "Substitute the acceleration into either equation."),
        S("Speed at C", "What is the speed at $C$?", U(vC, "m/s"), [U(u0 + a_ * t1, "m/s"), U(u0 + a_ * t2, "m/s"), U(tot / tt, "m/s"), U(a_ * tt, "m/s")], T(r"$<u0> + <a_> \times <tt>$."))]


@q(KN, "Velocity given as a quadratic in time", "medium")
def _():
    p, s = r(1, 5), r(2, 9)
    need(p < s)
    K = c(1, 2, 3)
    V = sp.expand(K * (t - p) * (t - s))
    A = sp.diff(V, t)
    X = sp.integrate(V, t)
    d = -(X.subs(t, s) - X.subs(t, p))
    ok(near(area(-V, p, s, t), d) and d == Q(K * (s - p) ** 3, 6))
    a0, v0 = A.subs(t, p), V.subs(t, 0)
    ta = Q(p + s, 2)
    ms2 = lambda v: f"${tex(v)}" + r"\,\text{m s}^{-2}$"
    ms_ = lambda v: f"${tex(v)}" + r"\,\text{m}$"
    ss = lambda v, w: f"$t = {tex(v)}$ and $t = {tex(w)}$"
    return T(r"A particle $P$ moves in a straight line. Its velocity $v\,\text{m s}^{-1}$ at time $t$ seconds is given by $v = <V>$. Find the times at which $P$ is at instantaneous rest, the acceleration at the first of these times, and the distance travelled by $P$ between them."), [
        S("Times at rest", "At what times is $P$ at rest?", ss(p, s), [ss(0, p + s), ss(p, s + 1), ss(ta, 2 * s), ss(p * K if K > 1 else p + 1, s * 2)], T(r"$<V> = 0$ gives $t = <p>$ and $t = <s>$.")),
        S("Acceleration", T("What is the acceleration when $t = <p>$?"), ms2(a0), [ms2(-a0), ms2(v0), ms2(A.subs(t, 0)), ms2(a0 / 2)], T(r"The acceleration is $<A>$.")),
        S("Distance", "What is the distance travelled between these times?", ms_(d), [ms_(2 * d), ms_(abs(X.subs(t, s)) + abs(X.subs(t, p)) + 1), ms_(d / 2), ms_(d + s - p)], T(r"Integrate the velocity from $<p>$ to $<s>$; the result is negative, so take its size."))]


@q(KN, "Greatest velocity from a displacement formula", "medium")
def _():
    B, A = r(1, 4), r(1, 2)
    P = 3 * B * c(1, 2, 3)
    X = sp.expand(P * t**2 - A * t**3)
    V, AC = sp.diff(X, t), sp.diff(X, t, 2)
    tm = Q(P, 3 * A)
    vm, tr = V.subs(t, tm), Q(2 * P, 3 * A)
    ok(all(V.subs(t, tm + e) < vm for e in (Q(1, 20), -Q(1, 20))))
    ms_ = lambda v: f"${tex(v)}" + r"\,\text{m s}^{-1}$"
    tt = lambda v: f"$t = {tex(v)}$"
    s1 = X.subs(t, tr)
    m_ = lambda v: f"${tex(v)}" + r"\,\text{m}$"
    return T(r"A particle moves in a straight line from a point $O$. Its displacement from $O$ after $t$ seconds is $s$ metres, where $s = <X>$ for $t \geq 0$. Find the greatest velocity of the particle, and its displacement when it first comes to instantaneous rest after leaving $O$."), [
        S("Velocity", "What is the velocity in terms of $t$?", V, [AC, sp.expand(X / t), sp.integrate(X, t), sp.expand(V + 3 * A * t**2)], "Differentiate the displacement."),
        S("Time of greatest velocity", "At what time is the velocity greatest?", tt(tm), [tt(tr), tt(tm / 2), tt(tm + 1), tt(2 * tr)], T(r"The acceleration $<AC>$ is zero at $t = <tm>$.")),
        S("Greatest velocity", "What is the greatest velocity?", ms_(vm), [ms_(X.subs(t, tm)), ms_(2 * vm), ms_(vm / 2), ms_(vm + P)], T(r"Substitute $t = <tm>$ into $<V>$.")),
        S("Displacement at rest", "What is the displacement when it next comes to rest?", m_(s1), [m_(X.subs(t, tm)), m_(2 * s1), m_(s1 / 2), m_(s1 + tm)], T(r"$<V> = 0$ at $t = <tr>$, where $s = <s1>$."))]


@q(KN, "One particle catching another", "hard")
def _():
    V, a_, tm = r(6, 20), c(1.0, 1.5, 2.0, 2.5, 3.0, 4.0), r(6, 16)
    D = V * tm - a_ * tm * tm / 2
    dl = r(1, 4)
    # P passes A at constant V; Q starts from rest at A dl seconds later with acceleration a
    # a T^2 / 2 = V (T + dl)
    disc = V * V + 2 * a_ * V * dl
    Tt = (V + math.sqrt(disc)) / a_
    need(abs(Tt - round(Tt)) < 1e-9)
    Tt = int(round(Tt))
    X = V * (Tt + dl)
    ok(near(simulate(lambda w: a_, 0, Tt)[0], X))
    vq, h_ = a_ * Tt, f"{a_ / 2:g}"
    eq = lambda i, j: f"${i} = {j}$"
    tv = V / a_
    return T(r"A car passes a point $A$ at a constant speed of $<V>\,\text{m s}^{-1}$. A motorcycle starts from rest at $A$ $<dl>$ s later and accelerates at $<a_>\,\text{m s}^{-2}$ in the same direction. Find the time for which the motorcycle has been moving when it draws level with the car, and its distance from $A$ and speed at that instant."), [
        S("Equation", "With $T$ seconds the time for which the motorcycle has been moving, which equation is correct?", eq(f"{h_}T^2", f"{V}(T + {dl})"), [eq(f"{h_}T^2", f"{V}(T - {dl})"), eq(f"{h_}(T + {dl})^2", f"{V}T"), eq(f"{a_:g}T^2", f"{V}(T + {dl})")], T(r"The car has been moving for $<dl>$ s longer, and the distances from $A$ are equal.")),
        S("Time", "What is the value of $T$?", U(Tt, "s"), [U(2 * tv, "s"), U(tv, "s"), U(Tt + dl, "s"), U(Tt - dl, "s")], "Take the positive root of the quadratic."),
        S("Distance", "How far from $A$ are they at this instant?", U(X, "m"), [U(V * Tt, "m"), U(V * (Tt - dl), "m"), U(2 * X, "m"), U(a_ * (Tt + dl) ** 2 / 2, "m")], T(r"$<V> \times (<Tt> + <dl>)$.")),
        S("Speed", "What is the speed of the motorcycle at this instant?", U(vq, "m/s"), [U(V, "m/s"), U(vq / 2, "m/s"), U(a_ * (Tt + dl), "m/s"), U(X / Tt, "m/s")], T(r"$<a_> \times <Tt>$."))]


# ------------------------------------------------------------------ Forces
@q(FO, "Resultant of two forces", "easy")
def _():
    P, Q_, an = r(5, 30), r(5, 30), c(30, 40, 50, 60, 70, 110, 120, 130)
    need(P != Q_)
    X, Y = P + Q_ * dcos(an), Q_ * dsin(an)
    need(X > 1)
    R_, di = math.hypot(X, Y), math.degrees(math.atan2(Y, X))
    ok(near(R_**2, P * P + Q_ * Q_ + 2 * P * Q_ * dcos(an)))
    d = lambda v: rf"${D1(v)}^\circ$"
    return T(r"Two forces of magnitudes $<P>$ N and $<Q_>$ N act at a point. The angle between their directions is $<an>^\circ$. Find the magnitude of the resultant and the angle it makes with the $<P>$ N force."), [
        S("Component along the first force", T("What is the component of the resultant in the direction of the $<P>$ N force?"), U(X, "N"), [U(P + Q_ * dsin(an), "N"), U(abs(P - Q_ * dcos(an)), "N"), U(P + Q_, "N"), U(abs(Q_ * dcos(an)), "N")], T(r"$<P> + <Q_>\cos <an>^\circ$.")),
        S("Magnitude", "What is the magnitude of the resultant?", U(R_, "N"), [U(P + Q_, "N"), U(math.hypot(P, Q_), "N"), U(math.sqrt(P * P + Q_ * Q_ - 2 * P * Q_ * dcos(an)), "N"), U(X + Y, "N")], T(r"The perpendicular component is $<Q_>\sin <an>^\circ = <Y>$; use Pythagoras.")),
        S("Direction", T("What angle does the resultant make with the $<P>$ N force?"), d(di), [d(90 - di), d(an / 2), d(an - di), d(di + 10)], T(r"$\tan^{-1}$ of $<Y> \div <X>$."))]


@q(FO, "Particle held by a string and a horizontal force", "easy")
def _():
    m, an = c(0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.2, 1.5, 2, 2.5, 3, 4), c(20, 25, 30, 35, 40, 50, 55)
    W = 10 * m
    TT, F_ = W / dcos(an), W * dtan(an)
    ok(near(TT**2, W * W + F_ * F_))
    ms_ = f"{m:g}"
    return T(r"A particle of mass $<ms_>$ kg hangs in equilibrium at the end of a light string. A horizontal force of magnitude $F$ N acts on the particle, and the string makes an angle of $<an>^\circ$ with the vertical. Find the tension in the string and the value of $F$."), [
        S("Vertical equation", "With tension $T$ N, which equation is correct?", T(r"$T\cos <an>^\circ = <W>$"), [T(r"$T\sin <an>^\circ = <W>$"), T(r"$T = <W>\cos <an>^\circ$"), T(r"$T\cos <an>^\circ = <ms_>$")], T(r"Resolve vertically; the weight is $<W>$ N.")),
        S("Tension", "What is the tension?", U(TT, "N"), [U(W * dcos(an), "N"), U(W / dsin(an), "N"), U(W, "N"), U(TT / 10, "N")], T(r"$<W> \div \cos <an>^\circ$.")),
        S("Force", "What is the value of $F$?", U(F_), [U(W * dsin(an)), U(W / dtan(an)), U(TT * dcos(an)), U(F_ * 2)], T(r"Resolve horizontally: $F = T\sin <an>^\circ = <F_>$."))]


@q(FO, "Coefficient of friction with an angled pull", "medium")
def _():
    m, an, P = r(2, 12), c(15, 20, 25, 30, 35), r(5, 45)
    W = 10 * m
    H, V = P * dcos(an), P * dsin(an)
    N_ = W - V
    mu = H / N_
    need(0.1 < mu < 0.85 and N_ > 5)
    ok(near(P, mu * W / (dcos(an) + mu * dsin(an))))
    return T(r"A block of mass $<m>$ kg is on a rough horizontal floor. It is pulled by a force of magnitude $<P>$ N acting at $<an>^\circ$ above the horizontal, and is on the point of moving. Find the coefficient of friction between the block and the floor."), [
        S("Normal reaction", "What is the normal reaction from the floor?", U(N_, "N"), [U(W, "N"), U(W + V, "N"), U(W - H, "N") if W > H else "", U(V, "N")], T(r"$<W> - <P>\sin <an>^\circ$.")),
        S("Friction", "What is the friction force?", U(H, "N"), [U(P, "N"), U(V, "N"), U(N_, "N"), U(H / 2, "N")], T(r"$<P>\cos <an>^\circ$.")),
        S("Coefficient of friction", "What is the coefficient of friction?", U(mu), [U(H / W), U(H / (W + V)), U(N_ / H), U(P / W)], "Friction divided by normal reaction, since the block is about to move.")]


@q(FO, "Least and greatest force on a rough slope", "hard")
def _():
    m, an, mu = r(2, 12), c(20, 25, 30, 35, 40), c(0.1, 0.15, 0.2, 0.25, 0.3)
    need(mu < dtan(an) - 0.1)
    W = 10 * m
    N_, cp = W * dcos(an), W * dsin(an)
    F_ = mu * N_
    lo, hi = cp - F_, cp + F_
    ok(near(lo + hi, 2 * cp) and near(hi - lo, 2 * mu * N_) and lo > 0)
    two = lambda i, j: f"${sf(i)}$ N and ${sf(j)}$ N"
    return T(r"A block of mass $<m>$ kg rests on a rough plane inclined at $<an>^\circ$ to the horizontal. The coefficient of friction is $<mu>$. A force of magnitude $P$ N acts on the block up the plane, along a line of greatest slope. Find the least and greatest values of $P$ for which the block stays in equilibrium."), [
        S("Normal reaction", "What is the normal reaction?", U(N_, "N"), [U(cp, "N"), U(W, "N"), U(m * dcos(an), "N"), U(W / dcos(an), "N")], T(r"$<W>\cos <an>^\circ$.")),
        S("Greatest friction", "What is the greatest possible friction force?", U(F_, "N"), [U(mu * W, "N"), U(mu * cp, "N"), U(N_ / mu, "N"), U(F_ * 2, "N")], T(r"$<mu> \times <N_>$.")),
        S("Least and greatest P", "What are the least and greatest values of $P$?", two(lo, hi), [two(cp, hi), two(lo, cp), two(N_ - F_, N_ + F_), two(F_, cp)], T(r"The component of the weight down the plane is $<cp>$ N. Friction acts up the plane for the least value and down it for the greatest."))]


# ------------------------------------------------------------------ Newton's laws
@q(NL, "Person in a lift", "easy")
def _():
    m, L, a_, up = r(45, 90), r(300, 900), c(0.4, 0.5, 0.8, 1.2, 1.5, 2.0), c(True, False)
    sgn = 1 if up else -1
    R_, TT = m * (10 + sgn * a_), (m + L) * (10 + sgn * a_)
    ok(near(TT - L * 10 - R_, sgn * L * a_))
    w = "upwards" if up else "downwards"
    tot = m + L
    return T(r"A person of mass $<m>$ kg stands on the floor of a lift of mass $<L>$ kg. The lift has an acceleration of $<a_>\,\text{m s}^{-2}$ <w>. Find the force exerted on the person by the floor, and the tension in the lift cable."), [
        S("Force from the floor", "What is the force exerted on the person by the floor?", U(R_, "N"), [U(10 * m, "N"), U(m * (10 - sgn * a_), "N"), U(m * a_, "N"), U(m * 9, "N")], T(r"Newton's second law for the person: the weight is $<i>$ N and the resultant is $<m> \times <a_>$ N <w>.", i=10 * m)),
        S("Tension", "What is the tension in the cable?", f"${TT:.0f}" + r"\,\text{N}$" if TT == int(TT) else U(TT, "N"), [f"${i:.0f}" + r"\,\text{N}$" for i in (tot * 10, tot * (10 - sgn * a_), L * (10 + sgn * a_), TT - 2 * R_)], T(r"Treat the lift and person as one body of mass $<tot>$ kg."))]


@q(NL, "Particles joined over a pulley", "easy")
def _():
    M_, m = c(0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.2, 1.5, 2, 3, 4, 5), c(0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.5, 2, 3)
    need(M_ > m and M_ < 6 * m)
    a_, H = 10 * (M_ - m) / (M_ + m), c(0.5, 0.8, 1.2, 1.5, 2)
    TT = m * (10 + a_)
    ok(near(M_ * (10 - a_), TT))
    v = math.sqrt(2 * a_ * H)
    ok(near(simulate(lambda w: a_, 0, v / a_)[0], H))
    ms_, mm = f"{M_:g}", f"{m:g}"
    return T(r"Particles $A$ and $B$, of masses $<ms_>$ kg and $<mm>$ kg, are attached to the ends of a light inextensible string which passes over a fixed smooth pulley. The particles are released from rest with $A$ at a height of $<H>$ m above the floor and both parts of the string vertical. Find the acceleration of the particles, the tension in the string, and the speed with which $A$ hits the floor."), [
        S("Acceleration", "What is the acceleration?", U(a_, "m/s2"), [U(10 * (M_ - m) / M_, "m/s2"), U(10 * m / M_, "m/s2"), U(10 * (M_ - m), "m/s2"), U(10, "m/s2"), U(a_ / 2, "m/s2")], T(r"$<i> - <j> = (<ms_> + <mm>)a$.", i=f"{10 * M_:g}", j=f"{10 * m:g}")),
        S("Tension", "What is the tension in the string?", U(TT, "N"), [U(10 * m, "N"), U(10 * M_, "N"), U(m * (10 - a_), "N"), U(M_ * (10 + a_), "N")], T(r"For $B$: $T - <j> = <mm> \times <a_>$.", j=f"{10 * m:g}")),
        S("Speed", "With what speed does $A$ hit the floor?", U(v, "m/s"), [U(math.sqrt(20 * H), "m/s"), U(2 * a_ * H, "m/s"), U(math.sqrt(a_ * H), "m/s"), U(a_ * H, "m/s")], T(r"$v^2 = 2 \times <a_> \times <H>$."))]


@q(NL, "Car towing a trailer", "medium")
def _():
    M_, m, R1, R2, a_ = r(8, 18) * 100, r(3, 9) * 100, r(3, 9) * 50, r(2, 6) * 50, c(0.2, 0.4, 0.5, 0.6, 0.8, 1.2)
    need(R1 != R2)
    D = (M_ + m) * a_ + R1 + R2
    TT = m * a_ + R2
    ok(near(D - R1 - TT, M_ * a_) and abs(D - round(D)) < 1e-6)
    D, TT = int(round(D)), int(round(TT))
    d2 = (R1 + R2) / (M_ + m)
    N_ = lambda v: f"${v:.0f}" + r"\,\text{N}$"
    return T(r"A car of mass $<M_>$ kg tows a trailer of mass $<m>$ kg along a straight horizontal road by a light rigid tow-bar. The resistances to motion are $<R1>$ N on the car and $<R2>$ N on the trailer. The driving force of the engine is $<D>$ N. Find the acceleration, the tension in the tow-bar, and the deceleration when the driving force is removed."), [
        S("Acceleration", "What is the acceleration?", U(a_, "m/s2"), [U(D / (M_ + m), "m/s2"), U((D - R1) / (M_ + m), "m/s2"), U((D - R1 - R2) / M_, "m/s2"), U(a_ * 2, "m/s2")], T(r"$<D> - <R1> - <R2> = (<M_> + <m>)a$.")),
        S("Tension", "What is the tension in the tow-bar?", N_(TT), [N_(m * a_), N_(D - R1), N_(M_ * a_ + R1), N_(abs(m * a_ - R2) or 10)], T(r"For the trailer: $T - <R2> = <m> \times <a_>$.")),
        S("Deceleration", "What is the deceleration when the driving force is removed?", U(d2, "m/s2"), [U(R1 / M_, "m/s2"), U(R2 / m, "m/s2"), U(R1 / (M_ + m), "m/s2"), U((R1 + R2) / M_, "m/s2")], T(r"$(<R1> + <R2>) \div (<M_> + <m>)$."))]


@q(NL, "Sliding down a rough slope", "medium")
def _():
    an, mu, L, m = c(25, 30, 35, 40, 45), c(0.1, 0.15, 0.2, 0.25, 0.3, 0.35), r(2, 12), r(2, 9)
    a_ = 10 * dsin(an) - 10 * mu * dcos(an)
    need(a_ > 1)
    F_, v = mu * m * 10 * dcos(an), math.sqrt(2 * a_ * L)
    tt = v / a_
    ok(near(m * v * v / 2, m * 10 * L * dsin(an) - F_ * L) and near(simulate(lambda w: a_, 0, tt)[0], L))
    return T(r"A box of mass $<m>$ kg is released from rest on a rough plane inclined at $<an>^\circ$ to the horizontal. The coefficient of friction between the box and the plane is $<mu>$. Find the friction force, the acceleration of the box, and its speed after it has slid $<L>$ m."), [
        S("Friction", "What is the friction force?", U(F_, "N"), [U(mu * m * 10, "N"), U(mu * m * 10 * dsin(an), "N"), U(m * 10 * dcos(an), "N"), U(F_ / 10, "N")], T(r"$<mu> \times <i>\cos <an>^\circ$.", i=10 * m)),
        S("Acceleration", "What is the acceleration?", U(a_, "m/s2"), [U(10 * dsin(an), "m/s2"), U(10 * dsin(an) + 10 * mu * dcos(an), "m/s2"), U(10 * (1 - mu), "m/s2"), U(abs(10 * dcos(an) - 10 * mu * dsin(an)), "m/s2")], T(r"$<i>\sin <an>^\circ - <F_> = <m>a$.", i=10 * m)),
        S("Speed", T("What is the speed after $<L>$ m?"), U(v, "m/s"), [U(math.sqrt(20 * dsin(an) * L), "m/s"), U(2 * a_ * L, "m/s"), U(a_ * L, "m/s"), U(math.sqrt(a_ * L), "m/s")], T(r"$v^2 = 2 \times <a_> \times <L>$."))]


@q(NL, "Block on a rough table joined to a hanging block", "hard")
def _():
    M_, m, mu, H = r(2, 8), r(1, 6), c(0.1, 0.2, 0.25, 0.3, 0.4, 0.5), c(0.5, 0.8, 1, 1.2, 1.5, 2)
    F_ = mu * M_ * 10
    need(m * 10 > F_ + 5)
    a_ = (m * 10 - F_) / (M_ + m)
    TT, v = M_ * a_ + F_, math.sqrt(2 * a_ * H)
    X = v * v / (2 * mu * 10)
    ok(near(m * 10 - TT, m * a_) and near(m * 10 * H, F_ * H + (M_ + m) * v * v / 2) and near(F_ * X, M_ * v * v / 2))
    return T(r"A block $A$ of mass $<M_>$ kg is on a rough horizontal table. It is attached to a light inextensible string which passes over a small smooth pulley at the edge of the table and carries a block $B$ of mass $<m>$ kg, hanging $<H>$ m above the floor. The coefficient of friction between $A$ and the table is $<mu>$. The system is released from rest and $A$ does not reach the pulley. Find the acceleration, the speed when $B$ reaches the floor, and the further distance that $A$ moves before coming to rest."), [
        S("Friction", "What is the friction force on $A$?", U(F_, "N"), [U(mu * m * 10, "N"), U(mu * M_, "N"), U(M_ * 10, "N"), U(mu * (M_ + m) * 10, "N")], T(r"$<mu> \times <i>$.", i=10 * M_)),
        S("Acceleration", "What is the acceleration?", U(a_, "m/s2"), [U(m * 10 / (M_ + m), "m/s2"), U((m * 10 - F_) / M_, "m/s2"), U((m * 10 - F_) / m, "m/s2"), U((m * 10 + F_) / (M_ + m), "m/s2")], T(r"$<i> - <F_> = (<M_> + <m>)a$.", i=10 * m)),
        S("Speed", "What is the speed when $B$ reaches the floor?", U(v, "m/s"), [U(math.sqrt(20 * H), "m/s"), U(2 * a_ * H, "m/s"), U(a_ * H, "m/s"), U(math.sqrt(a_ * H), "m/s")], T(r"$v^2 = 2 \times <a_> \times <H>$.")),
        S("Further distance", "How much further does $A$ move?", U(X, "m"), [U(H, "m"), U(v * v / (mu * 10), "m"), U(v / (mu * 10), "m"), U(v * v / 20, "m")], T(r"The string is now slack, so the deceleration is $<mu> \times 10$."))]


# ------------------------------------------------------------------ Momentum
@q(MO, "Particles that join together", "easy")
def _():
    m1, m2, u1, u2 = c(0.2, 0.3, 0.4, 0.5, 0.6, 1.5, 2, 3, 4), c(0.1, 0.2, 0.4, 0.5, 0.8, 1, 2, 3, 5), r(3, 12), r(1, 8)
    need(m1 != m2 and u1 != u2)
    p1, p2 = m1 * u1, m2 * u2
    need(abs(p1 - p2) > 0.2 and p1 > p2)
    v = (p1 - p2) / (m1 + m2)
    K0, K1 = (m1 * u1**2 + m2 * u2**2) / 2, (m1 + m2) * v * v / 2
    ok(near(K0 - K1, m1 * m2 * (u1 + u2) ** 2 / (2 * (m1 + m2))))
    A, B = f"{m1:g}", f"{m2:g}"
    return T(r"Particles $P$ and $Q$, of masses $<A>$ kg and $<B>$ kg, move directly towards each other on a smooth horizontal surface with speeds $<u1>\,\text{m s}^{-1}$ and $<u2>\,\text{m s}^{-1}$ respectively. They collide and join together. Find the speed of the combined particle and the kinetic energy lost in the collision."), [
        S("Total momentum", "What is the size of the total momentum before the collision?", U(p1 - p2, "N s"), [U(p1 + p2, "N s"), U(p1, "N s"), U((m1 + m2) * (u1 - u2), "N s") if u1 > u2 else U((m1 + m2) * u1, "N s"), U(p2, "N s")], T(r"$<A> \times <u1> - <B> \times <u2>$; the velocities are in opposite directions.")),
        S("Speed", "What is the speed of the combined particle?", U(v, "m/s"), [U((p1 + p2) / (m1 + m2), "m/s"), U(abs(u1 - u2) / 2, "m/s"), U((p1 - p2) / m1, "m/s"), U(p1 / (m1 + m2), "m/s")], T(r"Divide by the total mass, $<A> + <B>$.")),
        S("Energy lost", "How much kinetic energy is lost?", U(K0 - K1, "J"), [U(K0, "J"), U(K1, "J"), U(K0 + K1, "J"), U(2 * (K0 - K1), "J")], T(r"Before: $<K0>$ J. After: $<K1>$ J, to 3 significant figures."))]


@q(MO, "Collision with a particle at rest", "easy")
def _():
    m1, m2, u1, v1 = r(1, 8), r(1, 8), r(3, 12), nz(-4, 5)
    v2 = Q(m1 * (u1 - v1), m2)
    need(v2 > v1 and m1 != m2 and abs(v1) < u1)
    loss = Q(m1 * u1**2 - m1 * v1**2, 2) - m2 * v2**2 / 2
    need(loss > 0)
    ok(m1 * u1 == m1 * v1 + m2 * v2)
    way = "in its original direction" if v1 > 0 else "in the opposite direction"
    s1 = abs(v1)
    K0, K1 = Q(m1 * u1**2, 2), Q(m1 * v1**2, 2) + m2 * v2**2 / 2
    return T(r"A particle $P$ of mass $<m1>$ kg moves with speed $<u1>\,\text{m s}^{-1}$ on a smooth horizontal surface and collides directly with a particle $Q$ of mass $<m2>$ kg, which is at rest. After the collision $P$ moves with speed $<s1>\,\text{m s}^{-1}$ <way>. Find the speed of $Q$ after the collision and the kinetic energy lost."), [
        S("Momentum of Q", "What is the momentum of $Q$ after the collision?", U(m1 * (u1 - v1), "N s"), [U(m1 * (u1 + v1), "N s"), U(m1 * u1, "N s"), U(m1 * s1, "N s"), U(m2 * (u1 - v1), "N s")], T(r"Momentum is conserved: $<m1> \times <u1> - <m1> \times (<v1>)$.")),
        S("Speed of Q", "What is the speed of $Q$?", U(v2, "m/s"), [U(Q(m1 * (u1 + v1), m2), "m/s"), U(Q(m1 * u1, m2), "m/s"), U(u1 - v1, "m/s"), U(v2 * 2, "m/s")], T(r"Divide by the mass of $Q$, $<m2>$ kg.")),
        S("Energy lost", "How much kinetic energy is lost?", U(loss, "J"), [U(K0, "J"), U(K1, "J"), U(loss * 2, "J"), U(K0 + K1, "J")], "Kinetic energy before minus total kinetic energy after.")]


# ------------------------------------------------------------------ Energy
@q(EN, "Greatest speed and acceleration of a car", "easy")
def _():
    M_, R_, V, w = r(8, 18) * 100, r(4, 12) * 50, r(25, 45), r(8, 20)
    P = R_ * V
    D = P / w
    a_ = (D - R_) / M_
    need(P % 1000 == 0 and a_ > 0.1)
    kw = P // 1000
    ok(near(P, (M_ * a_ + R_) * w))
    return T(r"A car of mass $<M_>$ kg has an engine working at a constant rate of $<kw>$ kW. The car travels along a straight horizontal road against a constant resistance of $<R_>$ N. Find the greatest steady speed of the car, and its acceleration when its speed is $<w>\,\text{m s}^{-1}$."), [
        S("Greatest speed", "What is the greatest steady speed?", U(V, "m/s"), [U(V / 2, "m/s"), U(P / M_, "m/s"), U(math.sqrt(2 * P / M_), "m/s"), U(V + 5, "m/s")], T(r"At the greatest speed the driving force equals the resistance: $<P> \div <R_>$.")),
        S("Driving force", T(r"What is the driving force at $<w>\,\text{m s}^{-1}$?"), U(D, "N"), [U(P * w / 1000, "N"), U(R_, "N"), U(D - R_, "N"), U(D + R_, "N")], T(r"$<P> \div <w>$.")),
        S("Acceleration", "What is the acceleration at this speed?", U(a_, "m/s2"), [U(D / M_, "m/s2"), U((D + R_) / M_, "m/s2"), U(a_ * 2, "m/s2"), U(R_ / M_, "m/s2")], T(r"$<D> - <R_> = <M_>a$, with the driving force to 3 significant figures."))]


@q(EN, "Power needed on a hill", "medium")
def _():
    M_, R_, n_, w, P2 = r(8, 18) * 100, r(4, 12) * 50, c(10, 15, 20, 25, 40, 50), r(10, 25), 0
    W_ = M_ * 10 / n_
    D = R_ + W_
    P = D * w
    need(W_ == int(W_))
    W_ = int(W_)
    ok(near(P, R_ * w + M_ * 10 * w / n_))
    a0 = (D - R_) / M_
    Wt = 10 * M_
    kw = lambda v: U(v / 1000, "kW")
    return T(r"A car of mass $<M_>$ kg travels at a constant speed of $<w>\,\text{m s}^{-1}$ up a straight road inclined at $\sin^{-1}\frac{1}{<n_>}$ to the horizontal, against a constant resistance of $<R_>$ N. Find the power of the car's engine. The car then reaches a level road with the same resistance. Find its acceleration at that instant if the driving force is unchanged."), [
        S("Weight component", "What is the component of the weight down the slope?", U(W_, "N"), [U(Wt, "N"), U(M_ / n_, "N"), U(Wt * math.sqrt(1 - 1 / n_**2), "N"), U(2 * W_, "N")], T(r"$<Wt> \times \frac{1}{<n_>}$.")),
        S("Driving force", "What is the driving force up the hill?", U(D, "N"), [U(R_, "N"), U(abs(W_ - R_) or D * 2, "N"), U(Wt + R_, "N"), U(W_, "N")], T(r"The speed is constant, so the driving force is $<R_> + <W_>$.")),
        S("Power", "What is the power of the engine?", kw(P), [kw(R_ * w), kw(W_ * w), kw(P * 2), kw((Wt + R_) * w)], T(r"$<D> \times <w>$ watts.")),
        S("Acceleration", "What is the acceleration on reaching the level road?", U(a0, "m/s2"), [U(D / M_, "m/s2"), U(R_ / M_, "m/s2"), U((D + R_) / M_, "m/s2"), U(10 * a0, "m/s2")], T(r"The resultant force is now $<D> - <R_> = <W_>$ N."))]


@q(EN, "Speed on a smooth track", "easy")
def _():
    m, u1, h1, h2 = c(0.2, 0.3, 0.5, 0.8, 1.5, 2, 3), r(1, 8), r(4, 20), r(1, 12)
    need(h1 > h2 + 1)
    dh = h1 - h2
    v2 = u1 * u1 + 20 * dh
    v = math.sqrt(v2)
    ms_ = f"{m:g}"
    pe = m * 10 * dh
    ke = m * v2 / 2
    ok(near(ke - m * u1 * u1 / 2, pe) and near(simulate(lambda w: 10, u1, (v - u1) / 10)[0], dh))
    return T(r"A particle of mass $<ms_>$ kg slides along a smooth track in a vertical plane. It passes a point $A$, which is $<h1>$ m above the ground, with speed $<u1>\,\text{m s}^{-1}$. Find the loss in potential energy between $A$ and the point $B$, which is $<h2>$ m above the ground, and the speed of the particle at $B$."), [
        S("Potential energy", "What is the loss in potential energy from $A$ to $B$?", U(pe, "J"), [U(m * 10 * h1, "J"), U(m * 10 * h2, "J"), U(m * dh, "J"), U(m * 10 * (h1 + h2), "J")], T(r"$<ms_> \times 10 \times (<h1> - <h2>)$.")),
        S("Kinetic energy", "What is the kinetic energy at $B$?", U(ke, "J"), [U(pe, "J"), U(m * u1 * u1 / 2, "J"), U(abs(pe - m * u1 * u1 / 2) or pe * 3, "J"), U(2 * ke, "J")], T(r"Kinetic energy at $A$ plus the potential energy lost.")),
        S("Speed", "What is the speed at $B$?", U(v, "m/s"), [U(math.sqrt(20 * dh), "m/s"), U(u1 + math.sqrt(20 * dh), "m/s"), U(math.sqrt(u1 * u1 + 20 * h1), "m/s"), U(math.sqrt(u1 * u1 + 10 * dh), "m/s")], T(r"$v^2 = <u1>^2 + 20 \times <dh> = <v2>$."))]


@q(EN, "Work done against resistance on a slope", "medium")
def _():
    m, an, L, u0 = r(3, 20), c(20, 25, 30, 35, 40), r(4, 20), r(0, 5)
    pe = m * 10 * L * dsin(an)
    v = r(u0 + 2, 14)
    dk = m * (v * v - u0 * u0) / 2
    wr = pe - dk
    need(wr > 0.1 * pe)
    F_ = wr / L
    acc = 10 * dsin(an) - F_ / m
    ok(near(v * v, u0 * u0 + 2 * acc * L))
    st = "from rest" if u0 == 0 else rf"with speed ${u0}\,\text{{m s}}^{{-1}}$"
    return T(r"A crate of mass $<m>$ kg starts to slide <st> from the top of a ramp of length $<L>$ m, inclined at $<an>^\circ$ to the horizontal. It reaches the bottom with speed $<v>\,\text{m s}^{-1}$. A constant resistance acts on the crate. Find the work done against the resistance and the magnitude of the resistance."), [
        S("Potential energy", "What is the loss in potential energy?", U(pe, "J"), [U(m * 10 * L, "J"), U(m * 10 * L * dcos(an), "J"), U(m * L * dsin(an), "J"), U(2 * pe, "J")], T(r"$<i> \times <L>\sin <an>^\circ$.", i=10 * m)),
        S("Work against resistance", "What is the work done against the resistance?", U(wr, "J"), [U(pe + dk, "J"), U(dk, "J"), U(pe, "J"), U(abs(pe - 2 * dk) or 2 * pe, "J")], T(r"Potential energy lost minus the kinetic energy gained, $<dk>$ J.")),
        S("Resistance", "What is the magnitude of the resistance?", U(F_, "N"), [U(wr / (L * dsin(an)), "N"), U(pe / L, "N"), U(wr * L, "N"), U(F_ * 2, "N")], T(r"Divide the work done by the distance, $<L>$ m."))]
