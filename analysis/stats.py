"""Statistics for experiment results. Standard library only.

All games on one deck share their luck, so a deck is one sample. Every function here takes one value,
or one group of games, per deck and never treats games on the same deck as independent.
"""
import hashlib, json, math
from collections import defaultdict
from pathlib import Path
from statistics import NormalDist, fmean

Z = NormalDist().inv_cdf(0.975)
FEWEST = 30


def load(manifest_path):
    """The manifest of a finished run and its games by deck. Refuses unfinished runs and changed files."""
    path = Path(manifest_path)
    manifest = json.loads(path.read_text("utf8"))
    if manifest["status"] != "final": raise ValueError(f"{manifest['id']} is not finished")
    file = manifest["files"][0]
    data = (path.parent / file["path"]).read_bytes()
    if hashlib.sha256(data).hexdigest() != file["sha256"]: raise ValueError(f"{file['path']} does not match its checksum")
    decks = defaultdict(list)
    for line in data.decode("utf8").splitlines():
        game = json.loads(line)
        decks[game["deck"]].append(game)
    return manifest, list(decks.values())


def shares(scores):
    """Rule E8: tied winners split the win."""
    best = max(scores)
    return [(s == best) / scores.count(best) for s in scores]


def interval(samples, low=-math.inf, high=math.inf):
    """Mean and 95% interval of one value per deck. `low` and `high` are the limits of what is possible."""
    n = len(samples)
    if n < FEWEST: raise ValueError(f"{n} decks are too few for an interval, at least {FEWEST} are needed")
    mean = fmean(samples)
    if all(s == samples[0] for s in samples):
        # No variation, such as winning every game. A chance below 3 in n could still have stayed hidden.
        hidden = 1 - 0.05 ** (1 / n)
        room = (high - low) if math.isfinite(high - low) else 0
        return mean, max(low, mean - hidden * room), min(high, mean + hidden * room)
    margin = Z * math.sqrt(sum((s - mean) ** 2 for s in samples) / (n - 1) / n)
    return mean, max(low, mean - margin), min(high, mean + margin)


def p_value(samples, expected):
    """Two-sided chance of a mean at least this far from `expected` if that were the truth."""
    n = len(samples); mean = fmean(samples)
    error = math.sqrt(sum((s - mean) ** 2 for s in samples) / (n - 1) / n)
    if error == 0: return 1.0 if mean == expected else 0.0
    return 2 * (1 - NormalDist().cdf(abs(mean - expected) / error))


def holm(p_values):
    """Holm's correction: p-values adjusted for testing all of them together."""
    order = sorted(range(len(p_values)), key=lambda i: p_values[i])
    adjusted, highest = [0.0] * len(p_values), 0.0
    for rank, i in enumerate(order):
        highest = max(highest, min(1.0, (len(p_values) - rank) * p_values[i]))
        adjusted[i] = highest
    return adjusted


def seat_shares(decks, seat):
    """Share of wins of one seat, per deck."""
    return [fmean(shares(g["scores"])[seat] for g in games) for games in decks]


def head_to_head(decks, a, b):
    """Share of wins of entrant `a` against `b` in two-player games, per deck."""
    return [fmean(shares(g["scores"])[g["seats"].index(a)] for g in games if set(g["seats"]) == {a, b}) for games in decks]


def solve(matrix, columns):
    """Solves matrix * x = columns by elimination with pivoting."""
    n = len(matrix); rows = [list(matrix[i]) + list(columns[i]) for i in range(n)]
    for i in range(n):
        pivot = max(range(i, n), key=lambda r: abs(rows[r][i])); rows[i], rows[pivot] = rows[pivot], rows[i]
        rows[i] = [v / rows[i][i] for v in rows[i]]
        for r in range(n):
            if r != i and rows[r][i]: f = rows[r][i]; rows[r] = [v - f * w for v, w in zip(rows[r], rows[i])]
    return [row[n:] for row in rows]


def ratings(decks, entrants):
    """Bradley-Terry ratings of `entrants` on the Elo scale from two-player games: {entrant: (rating, low, high)}.

    The average is 0, and a tie counts as half a win for each. The intervals treat each deck as one sample
    (a "sandwich" estimate). Fails if some group never took a point from the rest, because then no finite rating fits.
    """
    n = len(entrants); at = {e: i for i, e in enumerate(entrants)}
    won = [[0.0] * n for _ in range(n)]
    per_deck = []
    for games in decks:
        part = defaultdict(float)
        for g in games:
            if not all(e in at for e in g["seats"]): continue
            i, j = (at[e] for e in g["seats"]); s, t = shares(g["scores"])
            part[i, j] += s; part[j, i] += t
        for (i, j), w in part.items(): won[i][j] += w
        per_deck.append(part)
    for start in range(n):
        reached, queue = {start}, [start]
        while queue:
            i = queue.pop()
            for j in range(n):
                if won[i][j] > 0 and j not in reached: reached.add(j); queue.append(j)
        if len(reached) < n: raise ValueError(f"entrant {entrants[start]} never took a point, directly or through others, from {sorted(entrants[j] for j in range(n) if j not in reached)}")
    theta = [0.0] * n
    chance = lambda i, j: 1 / (1 + math.exp(theta[j] - theta[i]))
    def curvature():
        h = [[1 / n] * n for _ in range(n)]  # The constant keeps the average at 0.
        for i in range(n):
            for j in range(n):
                if i != j: v = (won[i][j] + won[j][i]) * chance(i, j) * chance(j, i); h[i][i] += v; h[i][j] -= v
        return h
    for _ in range(100):
        slope = [sum(won[i][j] - (won[i][j] + won[j][i]) * chance(i, j) for j in range(n) if j != i) for i in range(n)]
        step = [s[0] for s in solve(curvature(), [[v] for v in slope])]
        largest = max(map(abs, step)); scale = min(1, 1 / largest) if largest else 1
        theta = [t + scale * s for t, s in zip(theta, step)]
        if largest < 1e-10: break
    else: raise ValueError("the ratings did not settle")
    spread = [[0.0] * n for _ in range(n)]
    for part in per_deck:
        pull = [0.0] * n
        for (i, j), w in part.items(): pull[i] += w - (w + part[j, i]) * chance(i, j)
        for i in range(n):
            for j in range(n): spread[i][j] += pull[i] * pull[j]
    half = solve(curvature(), spread)  # Then multiplied by the inverse again from the other side.
    covariance = solve(curvature(), [list(column) for column in zip(*half)])
    elo = 400 / math.log(10)
    return {e: (elo * theta[i], elo * (theta[i] - Z * math.sqrt(covariance[i][i])), elo * (theta[i] + Z * math.sqrt(covariance[i][i]))) for e, i in at.items()}


def expected_share(difference):
    """Win share that a rating difference predicts."""
    return 1 / (1 + 10 ** (-difference / 400))
