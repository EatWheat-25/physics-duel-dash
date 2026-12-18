"""Probability & Statistics 1 templates (Cambridge 9709). See lib.py for the helpers."""
from itertools import combinations, permutations, product
from statistics import NormalDist

from lib import *

RD, PC, PR, RV, ND = ("S1: Representation of data", "S1: Permutations and combinations", "S1: Probability",
                      "S1: Discrete random variables", "S1: The normal distribution")
C_ = math.comb
fact = math.factorial
Z = NormalDist()


def phi(z):
    """Normal probability by numerical integration, independent of NormalDist."""
    return 0.5 + float(mpmath.quad(lambda w: mpmath.exp(-w * w / 2), [0, z])) / math.sqrt(2 * math.pi)


# ------------------------------------------------------------------ Data
@q(RD, "Mean and standard deviation from totals", "easy")
def _():
    n_, mean, sd = r(8, 40), r(20, 180) / 2, r(15, 90) / 10
    sx = round(n_ * mean)
    sxx = round(n_ * (sd**2 + (sx / n_) ** 2))
    m = sx / n_
    var = sxx / n_ - m * m
    need(var > 1 and sf(var) != sf(math.sqrt(var)))
    s_ = math.sqrt(var)
    ok(near(var, (n_ * sxx - sx * sx) / n_**2))
    w = r(30, 95)
    m2 = (sx + w) / (n_ + 1)
    need(abs(m2 - m) > 0.15)
    n1 = n_ + 1
    return T(r"For $<n_>$ values of $x$ it is given that $\Sigma x = <sx>$ and $\Sigma x^2 = <sxx>$. Find the mean and standard deviation of the values. Another value, $<w>$, is then included. Find the new mean."), [
        S("Mean", "What is the mean?", U(m), [U(sxx / sx), U(sx / (n_ - 1)), U(sx / n1), U(m * 2)], T(r"$<sx> \div <n_>$.")),
        S("Standard deviation", "What is the standard deviation?", U(s_), [U(var), U(math.sqrt(sxx / n_)), U(math.sqrt(sxx - m * m)), U(s_ / 2)], T(r"The variance is $<sxx> \div <n_>$ minus the square of the mean; take the square root.")),
        S("New mean", "What is the new mean?", U(m2), [U((sx + w) / n_), U((m + w) / 2), U(sx / n1), U(m)], T(r"$(<sx> + <w>) \div <n1>$."))]


@q(RD, "Coded totals", "medium")
def _():
    n_, K = r(8, 30), c(10, 15, 20, 25, 30, 40, 50, 60, 100)
    xs = [K + r(-9, 22) for _i in range(n_)]
    s1 = sum(i - K for i in xs)
    s2 = sum((i - K) ** 2 for i in xs)
    need(s1 != 0)
    m, cm = sum(xs) / n_, s1 / n_
    var = sum(i * i for i in xs) / n_ - m * m
    s_ = math.sqrt(var)
    ok(near(var, s2 / n_ - cm * cm) and near(m, K + cm))
    tot = sum(xs)
    return T(r"For $<n_>$ values of $x$ it is given that $\Sigma(x - <K>) = <s1>$ and $\Sigma(x - <K>)^2 = <s2>$. Find the mean, the standard deviation and the value of $\Sigma x$."), [
        S("Mean", "What is the mean of $x$?", U(m), [U(cm), U(K - cm), U(s1 / (n_ - 1) + K + 1), U(m + 5)], T(r"$<K> + <s1> \div <n_>$.")),
        S("Standard deviation", "What is the standard deviation of $x$?", U(s_), [U(s_ + K), U(var), U(math.sqrt(s2 / n_)) if sf(math.sqrt(s2 / n_)) != sf(s_) else "", U(s_ * 2)], T(r"Coding does not change the spread: $<s2> \div <n_>$ minus the square of $<s1> \div <n_>$, then square root.")),
        S("Sum of x", r"What is the value of $\Sigma x$?", tot, [s1 + K, n_ * K, n_ * K - s1, s1], T(r"$<s1> + <n_> \times <K> = <tot>$."))]


@q(RD, "Combining two groups", "medium")
def _():
    n1, n2, m1, m2, s1, s2 = r(10, 40), r(10, 40), r(40, 80), r(40, 80), r(3, 12), r(3, 12)
    need(n1 != n2 and abs(m1 - m2) > 2 and s1 != s2)
    N = n1 + n2
    m = (n1 * m1 + n2 * m2) / N
    q1, q2 = n1 * (s1**2 + m1**2), n2 * (s2**2 + m2**2)
    var = (q1 + q2) / N - m * m
    ok(near(var, (n1 * s1**2 + n2 * s2**2) / N + n1 * n2 * (m1 - m2) ** 2 / N**2))
    s_ = math.sqrt(var)
    return T(r"The marks of $<n1>$ students in class $A$ have mean $<m1>$ and standard deviation $<s1>$. The marks of $<n2>$ students in class $B$ have mean $<m2>$ and standard deviation $<s2>$. Find the mean and standard deviation of the marks of all $<N>$ students."), [
        S("Mean", "What is the mean mark of all the students?", U(m), [U((m1 + m2) / 2), U((n2 * m1 + n1 * m2) / N), U((m1 + m2) / 2 + 1.5), U(m + 2)], T(r"$(<n1> \times <m1> + <n2> \times <m2>) \div <N>$.")),
        S("Sum of squares", r"What is $\Sigma x^2$ for class $A$?", f"${q1}$", [f"${n1 * (s1 + m1**2)}$", f"${n1 * m1**2}$", f"${n1 * (s1 + m1) ** 2}$", f"${s1**2 + m1**2}$"], T(r"$<n1> \times (<s1>^2 + <m1>^2)$.")),
        S("Standard deviation", "What is the standard deviation for all the students?", U(s_), [U((s1 + s2) / 2), U(math.sqrt((n1 * s1**2 + n2 * s2**2) / N)), U(var), U(s1 + s2)], T(r"Class $B$ has $\Sigma x^2 = <q2>$. Divide the combined total by $<N>$, subtract the square of the mean, then take the square root."))]


@q(RD, "Estimates from a grouped table", "easy")
def _():
    b_ = [0]
    for _i in range(4):
        b_.append(b_[-1] + c(5, 10, 10, 20))
    f = [r(3, 24) for _i in range(4)]
    n_ = sum(f)
    mid = [(b_[i] + b_[i + 1]) / 2 for i in range(4)]
    sx = sum(i * j for i, j in zip(f, mid))
    m = sx / n_
    up = sum(i * j for i, j in zip(f, b_[1:])) / n_
    lo = sum(i * j for i, j in zip(f, b_[:-1])) / n_
    widths = [b_[i + 1] - b_[i] for i in range(4)]
    k_ = r(0, 3)
    fd = f[k_] / widths[k_]
    ok(near(m, (up + lo) / 2))
    L, H, F_, wd = b_[k_], b_[k_ + 1], f[k_], widths[k_]
    need(fd != 1 and len({sf(m), sf(up), sf(lo)}) == 3)
    tab = "; ".join(rf"${b_[i]} \leq t < {b_[i + 1]}$: ${f[i]}$" for i in range(4))
    return T(r"The times, $t$ minutes, taken by $<n_>$ students to complete a puzzle are grouped as follows (interval: frequency). <tab>. A histogram is drawn. Find the frequency density of the class $<L> \leq t < <H>$, and an estimate of the mean time."), [
        S("Frequency density", "What is the frequency density of this class?", U(fd), [U(wd / F_), U(F_), U(F_ * wd), U(F_ / n_)], T(r"Frequency divided by class width: $<F_> \div <wd>$.")),
        S("Mean", "What is the estimate of the mean time?", U(m, "min"), [U(up, "min"), U(lo, "min"), U(sum(mid) / 4, "min"), U(m * 1.5, "min")], T(r"Use the mid-point of each class. The total is $<i>$, which is divided by $<n_>$.", i=f"{sx:g}"))]


# ------------------------------------------------------------------ Permutations and combinations
WORDS = ["BANANA", "LETTER", "PEPPER", "COFFEE", "BALLOON", "SUCCESS", "ENGINEER", "PARALLEL", "ALGEBRA", "BUTTER", "TOMORROW", "COMMITTEE",
         "ADDRESS", "CHEESE", "TATTOO", "MILLION", "KITCHEN", "ARRANGE", "BASEBALL", "TEATIME", "SEVENTEEN", "POTATOES"]


@q(PC, "Arranging the letters of a word", "easy")
def _():
    w = c(*WORDS)
    n_, cnt = len(w), {i: w.count(i) for i in sorted(set(w))}
    rep = [i for i in cnt.values() if i > 1]
    need(rep)
    tot = fact(n_)
    for i in rep:
        tot //= fact(i)
    big = max(cnt, key=lambda i: cnt[i])
    m = cnt[big]
    tog = tot * 1
    # all copies of the most common letter together: treat as one block
    tog = fact(n_ - m + 1)
    for l, i in cnt.items():
        if l != big:
            tog //= fact(i)
    if n_ <= 8:
        s_ = set(permutations(w))
        ok(len(s_) == tot and sum(big * m in "".join(i) for i in s_) == tog)
    ok(tot * math.prod(fact(i) for i in rep) == fact(n_))
    nt = tot - tog
    bt = r" \times ".join(f"{i}!" for i in rep)
    n1 = n_ - m + 1
    return T(r"Find the number of different arrangements of the $<n_>$ letters in the word $\text{<w>}$. Find also the number of these arrangements in which the $<m>$ letters $\text{<big>}$ are not all next to each other."), [
        S("All arrangements", "How many different arrangements are there?", tot, [fact(n_), fact(n_) // fact(m) if len(rep) > 1 else fact(n_) // m if m > 2 else fact(n_ - 1), tot * 2, tot // 2], T(r"$\frac{<n_>!}{<bt>} = <tot>$.")),
        S("Together", T(r"In how many arrangements are all the letters $\text{<big>}$ together?"), tog, [fact(n1) if fact(n1) != tog else tog * 3, tog * fact(m), fact(n_ - m), tot // m], T(r"Treat them as one block, giving $<n1>$ items, and allow for any other repeated letters.")),
        S("Not all together", T(r"In how many arrangements are the letters $\text{<big>}$ not all together?"), nt, [tog, tot - fact(n_ - m), nt * 2, fact(n_) - tog], T(r"$<tot> - <tog> = <nt>$."))]


@q(PC, "People standing in a line", "easy")
def _():
    b_, w = r(3, 6), r(2, 4)
    need(b_ + w <= 8 and b_ >= w)
    n_ = b_ + w
    tot, tog = fact(n_), fact(b_ + 1) * fact(w)
    sep = fact(b_) * math.perm(b_ + 1, w)
    s_ = [set(i) for i in combinations(range(n_), w)]
    k1 = sum(max(i) - min(i) == w - 1 for i in s_)
    k2 = sum(all(abs(i - j) > 1 for i, j in combinations(v, 2)) for v in s_)
    ok(k1 * fact(w) * fact(b_) == tog and k2 * fact(w) * fact(b_) == sep)
    gp, b1 = b_ + 1, b_ + 1
    return T(r"A group of $<b_>$ adults and $<w>$ children stand in a line. Find the number of ways in which they can stand (a) if the $<w>$ children are all next to each other, (b) if no two children are next to each other."), [
        S("Children together", "How many ways are there for part (a)?", tog, [fact(b_ + 1), fact(b_) * fact(w), tot, 2 * tog], T(r"$<b1>!$ for the block and the adults, times $<w>!$ inside the block.")),
        S("Gaps", "For part (b), how many gaps between and beside the adults can the children use?", gp, [b_, b_ - 1, n_, b_ + 2], T(r"$<b_>$ adults in a line leave $<gp>$ gaps, counting both ends.")),
        S("Children separated", "How many ways are there for part (b)?", sep, [tot - tog if tot - tog != sep else tot, fact(b_) * C_(b_ + 1, w), fact(b_) * fact(w), sep * 2], T(r"$<b_>!$ for the adults, then place the children in $<w>$ different gaps in order."))]


@q(PC, "Choosing a committee", "easy")
def _():
    m, w, k_ = r(5, 9), r(4, 8), r(4, 6)
    need(m != w)
    n_ = m + w
    wm = r(2, k_ - 2)
    ex = C_(m, wm) * C_(w, k_ - wm)
    tot = C_(n_, k_)
    al = tot - C_(m, k_)
    need(al != ex)
    km = k_ - wm
    ppl = [1] * m + [0] * w
    cs = [sum(i) for i in combinations(ppl, k_)]
    ok(cs.count(wm) == ex and sum(i < k_ for i in cs) == al)
    none = C_(m, k_)
    return T(r"A committee of $<k_>$ people is chosen from $<m>$ teachers and $<w>$ students. Find the number of ways of choosing the committee if it has (a) exactly $<wm>$ teachers, (b) at least $1$ student."), [
        S("Exactly", T("How many committees have exactly $<wm>$ teachers?"), ex, [C_(m, wm) + C_(w, km), C_(m, wm), tot, math.perm(m, wm) * math.perm(w, km)], T(r"$\binom{<m>}{<wm>} \times \binom{<w>}{<km>} = <ex>$.")),
        S("No students", "How many committees have no students?", none, [C_(w, k_) if C_(w, k_) else 1, math.perm(m, k_), C_(m, k_ - 1), 2 * none + 1], T(r"All $<k_>$ are teachers: $\binom{<m>}{<k_>} = <none>$.")),
        S("At least one", "How many committees have at least $1$ student?", al, [w * C_(n_ - 1, k_ - 1), none, tot, w * C_(m, k_ - 1)], T(r"$\binom{<n_>}{<k_>} - <none> = <al>$."))]


@q(PC, "Numbers made from digits", "medium")
def _():
    ds = sorted(g.sample(range(1, 10), r(5, 7)))
    k_ = r(3, 4)
    n_ = len(ds)
    ev = [i for i in ds if i % 2 == 0]
    need(1 <= len(ev) < n_)
    cut = c(*ds[1:-1])
    bg = [i for i in ds if i >= cut]
    need(len(bg) != len(ev))
    tot, e1 = math.perm(n_, k_), len(ev) * math.perm(n_ - 1, k_ - 1)
    g1 = len(bg) * math.perm(n_ - 1, k_ - 1)
    al = list(permutations(ds, k_))
    lim = cut * 10 ** (k_ - 1)
    ok(len(al) == tot and sum(i[-1] % 2 == 0 for i in al) == e1 and sum(int("".join(map(str, i))) > lim for i in al) == g1)
    dl, ne, nb, km = ", ".join(map(str, ds)), len(ev), len(bg), k_ - 1
    pr = math.perm(n_ - 1, k_ - 1)
    return T(r"Numbers with $<k_>$ digits are made using the digits $<dl>$. No digit is used more than once in any number. Find how many different numbers can be made (a) with no restriction, (b) if the number is even, (c) if the number is greater than $<lim>$."), [
        S("No restriction", "How many numbers can be made in part (a)?", tot, [n_**k_, C_(n_, k_), fact(n_), fact(k_)], T(r"The digits are used in order without repeats, so the number is $<tot>$.")),
        S("Even numbers", "How many of the numbers are even?", e1, [tot // 2, ne * math.perm(n_, k_ - 1), ne * (n_ - 1) ** km, tot - e1], T(r"$<ne>$ choices for the last digit, then $<pr>$ ways to fill the other places.")),
        S("Large numbers", T("How many of the numbers are greater than $<lim>$?"), g1, [(nb - 1) * pr if nb > 1 else pr * 4, tot - g1, nb * n_**km, nb * fact(km)], T(r"$<nb>$ choices for the first digit, then $<pr>$ ways to fill the other places."))]


# ------------------------------------------------------------------ Probability
@q(PR, "Taking balls without replacement", "easy")
def _():
    R_, B = r(3, 9), r(3, 9)
    need(R_ != B)
    n_ = R_ + B
    same_, diff = Q(R_ * (R_ - 1) + B * (B - 1), n_ * (n_ - 1)), Q(2 * R_ * B, n_ * (n_ - 1))
    rr = Q(R_ * (R_ - 1), n_ * (n_ - 1))
    al = list(permutations("R" * R_ + "B" * B, 2))
    ok(Q(sum(i[0] == i[1] for i in al), len(al)) == same_ and same_ + diff == 1)
    giv = rr / same_
    return T(r"A bag contains $<R_>$ red balls and $<B>$ blue balls. Two balls are taken at random, one after the other, without replacement. Find the probability that both balls are red, the probability that they have the same colour, and the probability that both are red given that they have the same colour."), [
        S("Both red", "What is the probability that both balls are red?", rr, [Q(R_ * R_, n_ * n_), Q(R_, n_), Q(R_ * (R_ - 1), n_ * n_), 2 * rr if 2 * rr < 1 else rr / 2], T(r"$\frac{<R_>}{<n_>} \times \frac{<i>}{<j>} = <rr>$.", i=R_ - 1, j=n_ - 1)),
        S("Same colour", "What is the probability that they have the same colour?", same_, [diff, Q(R_**2 + B**2, n_**2), rr, same_ / 2], "Add the probability of two red balls and the probability of two blue balls."),
        S("Conditional probability", "What is the probability that both are red, given that they have the same colour?", giv, [rr, same_, 1 - giv, rr * same_], T(r"$<rr> \div <same_> = <giv>$."))]


@q(PR, "Conditional probability from a tree", "medium")
def _():
    pa, pb, pc_ = r(2, 8) * 10, r(1, 9) * 5, r(1, 9) * 5
    need(pb != pc_)
    a_, b_, c_ = Q(pa, 100), Q(pb, 100), Q(pc_, 100)
    j = a_ * b_
    tot = j + (1 - a_) * c_
    ans = j / tot
    N = 10000
    ok(Q(N * a_ * b_, N * a_ * b_ + N * (1 - a_) * c_) == ans)
    d = lambda v: f"${float(v):.4f}".rstrip("0").rstrip(".") + "$"
    pn = 100 - pa
    ja, jb = f"{float(j):g}", f"{float((1 - a_) * c_):g}"
    return T(r"A factory has two machines. Machine $A$ makes $<pa>\%$ of the items and machine $B$ makes the rest. Of the items made by $A$, $<pb>\%$ are faulty. Of the items made by $B$, $<pc_>\%$ are faulty. An item is chosen at random. Find the probability that it is faulty, and the probability that it was made by machine $A$ given that it is faulty."), [
        S("Made by A and faulty", "What is the probability that the item was made by $A$ and is faulty?", d(j), [d(b_), d((1 - a_) * c_), d(a_ + b_) if a_ + b_ < 1 else d(a_), d(a_ * c_)], T(r"$<i> \times <k_>$.", i=f"{float(a_):g}", k_=f"{float(b_):g}")),
        S("Faulty", "What is the probability that the item is faulty?", d(tot), [d(b_ + c_), d((b_ + c_) / 2), d(j), d(a_ * c_ + (1 - a_) * b_)], T(r"$<ja> + <jb>$.")),
        S("Conditional probability", "What is the probability that it was made by $A$, given that it is faulty?", U(ans), [U(1 - ans), U(j), U(b_), U(tot)], T(r"Divide $<ja>$ by the probability that the item is faulty."))]


@q(PR, "Independent events", "easy")
def _():
    a_, b_ = Q(r(1, 9), 10), Q(r(1, 9), 10)
    need(a_ != b_ and a_ + b_ != 1)
    ind = c(True, False)
    bo = a_ * b_ if ind else Q(r(1, 40), 100)
    need(bo < min(a_, b_) and a_ + b_ - bo < 1 and (ind or bo != a_ * b_))
    un, cd = a_ + b_ - bo, bo / b_
    ok(un == 1 - (1 - a_ - b_ + bo) and cd * b_ == bo)
    f = lambda v: f"{float(v):.4f}".rstrip("0").rstrip(".")
    d = lambda v: f"${f(v)}$"
    A, B, J, P_ = f(a_), f(b_), f(un), f(a_ * b_)
    b0 = f(bo)
    yes = r"Independent, because $P(A \cap B) = P(A) \times P(B)$"
    no = r"Not independent, because $P(A \cap B) \neq P(A) \times P(B)$"
    oth = [r"Independent, because $P(A \cup B) = P(A) + P(B)$", r"Not independent, because $A$ and $B$ can happen together"]
    return T(r"Events $A$ and $B$ are such that $P(A) = <A>$, $P(B) = <B>$ and $P(A \cup B) = <J>$. Find $P(A \cap B)$ and $P(A \mid B)$, and determine whether $A$ and $B$ are independent."), [
        S("Both events", r"What is $P(A \cap B)$?", d(bo), [d(a_ * b_) if not ind else d(a_ + b_) if a_ + b_ < 1 else d(un - bo), d(1 - un), d(abs(un - a_)), d(abs(un - b_)), d(a_ + b_ - bo)], T(r"$<A> + <B> - <J> = <b0>$.")),
        S("Conditional probability", r"What is $P(A \mid B)$?", U(cd), [U(bo / a_), U(bo), U(1 - cd) if cd != Q(1, 2) else U(Q(3, 4)), U(bo * b_)], T(r"$<b0> \div <B>$.")),
        S("Independence", "Which statement is correct?", yes if ind else no, [no if ind else yes] + oth, T(r"$P(A) \times P(B) = <P_>$ and $P(A \cap B) = <b0>$."))]


# ------------------------------------------------------------------ Discrete random variables
@q(RV, "Unknown constant in a probability table", "easy")
def _():
    xs = sorted(g.sample(range(0, 7), 4))
    w = [r(1, 5) for _i in range(4)]
    tot = sum(w)
    K = Q(1, tot)
    need(tot in (8, 10, 12, 15, 16, 20, 9, 14) and len(set(w)) > 2)
    Ex = sum(i * j for i, j in zip(xs, w)) * K
    E2 = sum(i * i * j for i, j in zip(xs, w)) * K
    V = E2 - Ex**2
    many = [i for i, j in zip(xs, w) for _j in range(j)]
    ok(Q(sum((i - Ex) ** 2 for i in many), tot) == V)
    kx = lambda j: "k" if j == 1 else f"{j}k"
    tab = ", ".join(f"$P(X = {i}) = {kx(j)}$" for i, j in zip(xs, w))
    need(Ex != Q(sum(xs), 4))
    return T(r"The discrete random variable $X$ takes only the values $<i>$, where <tab>. Find the value of the constant $k$, $E(X)$ and $\text{Var}(X)$.", i=", ".join(map(str, xs))), [
        S("Constant", "What is the value of $k$?", K, [Q(1, sum(xs)), Q(1, 4), Q(1, tot + 1), Q(2, tot)], T(r"The probabilities add to $1$: $<tot>k = 1$.")),
        S("Expectation", "What is $E(X)$?", Ex, [Q(sum(xs), 4), Ex * tot, Ex + 1, Ex / 2], T(r"Multiply each value by its probability and add: $<Ex>$.")),
        S("Variance", r"What is $\text{Var}(X)$?", V, [E2, E2 - Ex, V + Ex, Ex**2], T(r"$E(X^2) = <E2>$, and then subtract $\left(<Ex>\right)^2$."))]


@q(RV, "Number of green counters chosen", "medium")
def _():
    G_, O, k_ = r(3, 7), r(3, 7), c(2, 3)
    need(G_ != O)
    n_ = G_ + O
    P = [Q(C_(G_, i) * C_(O, k_ - i), C_(n_, k_)) for i in range(k_ + 1)]
    Ex = sum(i * p for i, p in enumerate(P))
    V = sum(i * i * p for i, p in enumerate(P)) - Ex**2
    ok(sum(P) == 1 and Ex == Q(k_ * G_, n_))
    al = [sum(i) for i in combinations([1] * G_ + [0] * O, k_)]
    ok(Q(al.count(1), len(al)) == P[1])
    ba = Q(G_, n_)
    wd = {2: "Two", 3: "Three"}[k_]
    return T(r"A box contains $<G_>$ green counters and $<O>$ orange counters. <wd> counters are chosen at random without replacement. The random variable $X$ is the number of green counters chosen. Find $P(X = 1)$, $E(X)$ and $\text{Var}(X)$."), [
        S("Probability", "What is $P(X = 1)$?", P[1], [k_ * ba * (1 - ba) ** (k_ - 1), P[1] / k_, P[0], P[2]], T(r"$<G_> \times \binom{<O>}{<i>} \div \binom{<n_>}{<k_>} = <j>$.", i=k_ - 1, j=P[1])),
        S("Expectation", "What is $E(X)$?", Ex, [Q(k_, 2), Q(k_ * O, n_), ba, Ex + Q(1, 2)], "Multiply each value by its probability and add."),
        S("Variance", r"What is $\text{Var}(X)$?", V, [V + Ex**2, k_ * ba * (1 - ba), V + Ex, V * 2], T(r"$E(X^2) = <i>$, and then subtract $\left(<Ex>\right)^2$.", i=V + Ex**2))]


@q(RV, "Binomial probabilities", "easy")
def _():
    n_, p = r(7, 15), r(1, 9) / 10
    need(p != 0.5)
    b_ = lambda i: C_(n_, i) * p**i * (1 - p) ** (n_ - i)
    k_ = r(2, 4)
    need(b_(k_) > 0.03)
    ats = 1 - sum(b_(i) for i in range(k_))
    need(0.02 < ats < 0.98)
    dist = [1.0]
    for _i in range(n_):
        dist = [(dist[i] if i < len(dist) else 0) * (1 - p) + (dist[i - 1] * p if i else 0) for i in range(len(dist) + 1)]
    ok(near(dist[k_], b_(k_)) and near(sum(dist[k_:]), ats))
    mu, var, pc_ = n_ * p, n_ * p * (1 - p), round(100 * p)
    nk = n_ - k_
    qq = f"{1 - p:.1f}"
    return T(r"On average, $<pc_>\%$ of the people in a large town own a bicycle. A random sample of $<n_>$ people is chosen. Find the probability that exactly $<k_>$ of them own a bicycle, the probability that at least $<k_>$ of them do, and the variance of the number who do."), [
        S("Exactly", T("What is the probability that exactly $<k_>$ own a bicycle?"), U(b_(k_)), [U(p**k_ * (1 - p) ** nk), U(C_(n_, k_) * p**nk * (1 - p) ** k_), U(b_(k_ - 1)), U(b_(k_ + 1))], T(r"$\binom{<n_>}{<k_>} \times <p>^{<k_>} \times <qq>^{<nk>}$.")),
        S("At least", T("What is the probability that at least $<k_>$ own a bicycle?"), U(ats), [U(ats - b_(k_)), U(1 - ats), U(ats + b_(k_ - 1)), U(b_(k_))], T(r"Subtract the probabilities of $0$ up to $<i>$ from $1$.", i=k_ - 1)),
        S("Variance", "What is the variance of the number who own a bicycle?", U(var), [U(mu), U(math.sqrt(var)), U(n_ * p * p), U(var * 2)], T(r"$<n_> \times <p> \times <qq>$."))]


@q(RV, "Smallest sample size", "hard")
def _():
    p, lim = c(0.05, 0.08, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4), c(0.9, 0.95, 0.99, 0.98)
    q_ = round(1 - p, 2)
    cr = math.log(1 - lim) / math.log(q_)
    need(abs(cr - round(cr)) > 0.04)
    N = math.ceil(cr)
    ok(next(i for i in range(1, 500) if 1 - q_**i > lim) == N)
    rem = f"{1 - lim:.2g}"
    L, qs = f"{lim:g}", f"{q_:g}"
    ps = f"{p:g}"
    N1 = N + 1
    return T(r"The probability that a randomly chosen seed of a certain type fails to grow is $<ps>$. A random sample of $n$ seeds is planted. Find the smallest value of $n$ for which the probability that at least one seed fails to grow is greater than $<L>$."), [
        S("Inequality", "Which inequality must $n$ satisfy?", T(r"$<qs>^n < <rem>$"), [T(r"$<ps>^n < <rem>$"), T(r"$<qs>^n > <L>$"), T(r"$<ps>^n > <L>$"), T(r"$<qs>^n < <L>$")], T(r"$1 - P(\text{none fail}) > <L>$.")),
        S("Critical value", "What is the critical value of $n$?", U(cr), [U(math.log(lim) / math.log(q_)), U(math.log(1 - lim) / math.log(p)), U(1 / p), U(cr / 2)], T(r"$\ln <rem> \div \ln <qs>$.")),
        S("Smallest value", "What is the smallest value of $n$?", N, [N - 1, N1, 2 * N], T(r"Dividing by $\ln <qs>$, which is negative, reverses the inequality, so $n$ is greater than the critical value."))]


@q(RV, "Geometric distribution", "easy")
def _():
    p, k_ = c(0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.6), r(3, 6)
    q_ = 1 - p
    ex, bf, mean = q_ ** (k_ - 1) * p, 1 - q_ ** (k_ - 1), 1 / p
    ok(near(sum(q_ ** (i - 1) * p for i in range(1, k_)), bf) and near(sum(i * q_ ** (i - 1) * p for i in range(1, 900)), mean))
    ps, qs, km = f"{p:g}", f"{q_:g}", k_ - 1
    aft = 1 - bf - ex
    return T(r"The probability that Ali scores a goal with any kick is $<ps>$, independently of all other kicks. Ali kicks until a goal is scored. Find the probability that the first goal is scored with kick number $<k_>$, the probability that fewer than $<k_>$ kicks are needed, and the expected number of kicks."), [
        S("First goal", T("What is the probability that the first goal is with kick number $<k_>$?"), U(ex), [U(q_**k_ * p), U(p**km * q_), U(q_**km), U(C_(k_, 1) * p * q_**km)], T(r"$<km>$ misses and then a goal: $<qs>^{<km>} \times <ps>$.")),
        S("Fewer kicks", T("What is the probability that fewer than $<k_>$ kicks are needed?"), U(bf), [U(1 - q_**k_), U(1 - bf), U(1 - q_ ** (k_ - 2)), U(1 - ex)], T(r"$1 - <qs>^{<km>}$.")),
        S("Expected number", "What is the expected number of kicks?", U(mean), [U(1 / q_), U(p * k_), U(q_ / p), U(mean + 1)], T(r"$1 \div <ps>$."))]


# ------------------------------------------------------------------ Normal distribution
@q(ND, "Probability between two values", "easy")
def _():
    mu, sd = r(20, 160), r(15, 95) / 10
    z1, z2 = -r(3, 18) / 10, r(3, 20) / 10
    A, B = round(mu + z1 * sd, 1), round(mu + z2 * sd, 1)
    z1, z2 = (A - mu) / sd, (B - mu) / sd
    need(abs(abs(z1) - z2) > 0.1)
    P = Z.cdf(z2) - Z.cdf(z1)
    ok(near(P, phi(z2) - phi(z1)))
    N = r(2, 9) * 100
    ex = N * P
    need(abs(ex - round(ex)) < 0.4)
    z3 = lambda v: f"{v:.3f}"
    zz = lambda i, j: f"${z3(i)}$ and ${z3(j)}$"
    n_ = lambda v: f"${round(v)}$"
    return T(r"The masses, in grams, of apples are normally distributed with mean $<mu>$ and standard deviation $<sd>$. Find the probability that a randomly chosen apple has mass between $<A>$ g and $<B>$ g, and the expected number of apples with mass in this range in a random sample of $<N>$ apples."), [
        S("Standardising", "What are the two $z$-values?", zz(z1, z2), [zz((A - mu) / sd**2, (B - mu) / sd**2), zz(-z2, -z1), zz((A - mu) / math.sqrt(sd), (B - mu) / math.sqrt(sd))], "Subtract the mean and divide by the standard deviation."),
        S("Probability", "What is the probability?", U(P), [U(1 - P), U(abs(Z.cdf(z2) - Z.cdf(-z1))), U(Z.cdf(z2)), U(Z.cdf(z1))], "Subtract the probability below the lower value from the probability below the upper value."),
        S("Expected number", "What is the expected number of apples, to the nearest whole number?", n_(ex), [n_(N - ex), n_(N / 2), n_(N * Z.cdf(z2)), n_(ex / 2)], T(r"$<N>$ multiplied by the probability."))]


@q(ND, "Finding the standard deviation", "medium")
def _():
    mu, pc_, z_ = r(30, 200), c(5, 10, 20, 25, 30, 35, 40, 15, 12, 8), 0
    z_ = Z.inv_cdf(1 - pc_ / 100)
    sd0 = r(20, 120) / 10
    X = round(mu + z_ * sd0)
    need(X - mu >= 2)
    sd = (X - mu) / z_
    zr = f"{z_:.3f}"
    ok(near(1 - phi((X - mu) / sd), pc_ / 100, 1e-5))
    Y = mu - r(1, 9)
    need(0.15 < (mu - Y) / sd < 2.2)
    P = Z.cdf((Y - mu) / sd)
    d = X - mu
    ps = f"{pc_ / 100:g}"
    return T(r"The random variable $X$ is normally distributed with mean $<mu>$ and standard deviation $\sigma$. It is given that $P(X > <X>) = <ps>$. Find the value of $\sigma$, and $P(X < <Y>)$."), [
        S("z-value", T("What is the $z$-value for $<X>$?"), f"${zr}$", [f"$-{zr}$", f"${Z.cdf(pc_ / 100):.3f}$", f"${pc_ / 100:.3f}$", f"${Z.cdf(1 - pc_ / 100):.3f}$"], T(r"The area to the right is $<ps>$, so $z$ is positive.")),
        S("Standard deviation", r"What is the value of $\sigma$?", U(sd), [U(d * z_), U(d / Z.cdf(1 - pc_ / 100)), U(sd * 2), U(d / z_**2)], T(r"$\frac{<X> - <mu>}{\sigma} = <zr>$.")),
        S("Probability", T("What is $P(X < <Y>)$?"), U(P), [U(1 - P), U(abs(0.5 - P)), U(P / 2), U(P + pc_ / 100)], T(r"Standardise $<Y>$ with the value of $\sigma$ found; it is below the mean, so the probability is less than $0.5$."))]


@q(ND, "Finding the mean and standard deviation", "hard")
def _():
    p1, p2 = c(5, 10, 15, 20, 25, 30), c(5, 8, 10, 12, 20, 25, 35)
    need(p1 != p2)
    z1, z2 = Z.inv_cdf(p1 / 100), Z.inv_cdf(1 - p2 / 100)
    mu0, sd0 = r(30, 150), r(40, 150) / 10
    A, B = round(mu0 + z1 * sd0), round(mu0 + z2 * sd0)
    need(B - A > 5)
    sd = (B - A) / (z2 - z1)
    mu = A - z1 * sd
    ok(near(phi((A - mu) / sd), p1 / 100, 1e-5) and near(1 - phi((B - mu) / sd), p2 / 100, 1e-5))
    a1, a2 = f"{abs(z1):.3f}", f"{z2:.3f}"
    need(sf(mu) != sf((A + B) / 2))
    e2 = lambda i, j: rf"${A} - \mu = {i}\sigma$ and ${B} - \mu = {j}\sigma$"
    df = B - A
    return T(r"The times, in minutes, taken by runners to finish a race are normally distributed with mean $\mu$ and standard deviation $\sigma$. It is found that $<p1>\%$ of runners take less than $<A>$ minutes and $<p2>\%$ take more than $<B>$ minutes. Find the values of $\mu$ and $\sigma$."), [
        S("Equations", "Which pair of equations is correct?", e2("-" + a1, a2), [e2(a1, a2), e2("-" + a1, "-" + a2), e2("-" + a2, a1)], T(r"$<A>$ is below the mean, so its $z$-value is negative; $<B>$ is above the mean.")),
        S("Standard deviation", r"What is the value of $\sigma$?", U(sd), [U(df / (abs(z1) * z2)), U(df / abs(z2 - abs(z1))), U(sd / 2), U(sd * 2)], T(r"Subtracting the equations gives $<df> = (<a1> + <a2>)\sigma$.")),
        S("Mean", r"What is the value of $\mu$?", U(mu), [U((A + B) / 2), U(A + z1 * sd), U(B + z2 * sd), U(mu + 5)], T(r"$<A> + <a1> \times <sd>$."))]


@q(ND, "Normal approximation to a binomial", "hard")
def _():
    n_, p = r(8, 30) * 10, r(2, 8) / 10
    mu, var = n_ * p, n_ * p * (1 - p)
    s_ = math.sqrt(var)
    K = round(mu + c(-1, 1) * r(4, 18) / 10 * s_)
    need(abs(K - mu) > 1.5)
    z_ = (K + 0.5 - mu) / s_
    P = 1 - Z.cdf(z_)
    exact = sum(C_(n_, i) * p**i * (1 - p) ** (n_ - i) for i in range(K + 1, n_ + 1))
    ok(abs(P - exact) < 0.012 and near(P, 1 - phi(z_)))
    need(0.02 < P < 0.98)
    ms_ = f"{mu:g}"
    ps, qs = f"{p:g}", f"{1 - p:.1f}"
    two = lambda i, j: f"${i:g}$ and ${sf(j)}$"
    zs = lambda v: f"${v:.3f}$"
    kh = f"{K + 0.5:g}"
    return T(r"The probability that a customer at a shop pays by card is $<ps>$. Use a suitable approximation to find the probability that, of $<n_>$ randomly chosen customers, more than $<K>$ pay by card."), [
        S("Mean and variance", "What are the mean and variance of the approximating distribution?", two(mu, var), [two(mu, s_), two(round(n_ * (1 - p), 6), n_ * p * p) if p != 0.5 else two(mu, mu), two(mu, mu), two(mu, n_ * p * p)], T(r"The mean is $<n_> \times <ps>$, and the variance is the mean times $<qs>$.")),
        S("z-value", "What is the $z$-value?", zs(z_), [zs((K - mu) / s_), zs((K - 0.5 - mu) / s_), zs((K + 0.5 - mu) / var), zs(-z_)], T(r"More than $<K>$ means above $<kh>$ with the continuity correction.")),
        S("Probability", "What is the probability?", U(P), [U(1 - P), U(1 - Z.cdf((K - 0.5 - mu) / s_)), U(1 - Z.cdf((K - mu) / s_)), U(P / 2)], "Find the area to the right of the $z$-value.")]
