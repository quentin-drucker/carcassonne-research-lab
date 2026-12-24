"""Writes the tables of docs/findings-2.md and the numbers of the results page from the finished runs, as fixed in docs/analysis-plan-2.md and docs/analysis-plan-3.md.

python analysis/table_results.py          print the tables
python analysis/table_results.py write    put them into the document, and write data/site/table-results.json
"""
import json, sys
from itertools import combinations
from statistics import fmean

import stats
from first_results import ROOT, between, chance, fill, percent, table

DOCUMENT = ROOT / "docs/findings-2.md"
PAGE = ROOT / "data/site/table-results.json"
SIMPLE = {3: "tables-3", 4: "tables-4", 5: "tables-5"}
EXPERTS = {3: "experts-3", 4: "experts-4", 5: "experts-5"}
RATIO = "Wins per 100 of expert"
RUNS = [*SIMPLE.values(), "tournament-2", "master-2", *EXPERTS.values()]


def load(run):
    manifest, decks = stats.load(ROOT / f"results/{run}.json")
    return [a["name"] for a in manifest["agents"]], decks


def wins(decks, e):
    """Share of wins of entrant `e` over the tables it sits at, per deck."""
    return [fmean(stats.shares(g["scores"])[g["seats"].index(e)] for g in games if e in g["seats"]) for games in decks]


def points(decks, e): return fmean(g["scores"][g["seats"].index(e)] for games in decks for g in games if e in g["seats"])


def mixed(runs, name, tests, versus):
    """One table of win shares per table size, one of average points, and the planned differences."""
    data = {k: load(run) for k, run in runs.items()}
    names = data[3][0]; share = {(n, k): wins(decks, e) for k, (_, decks) in data.items() for e, n in enumerate(names)}
    order = sorted(names, key=lambda n: -fmean(fmean(share[n, k]) * k for k in runs))
    corrected = dict(zip(share, stats.holm([stats.p_value(s, 1 / k) for (_, k), s in share.items()]))) if tests else {}
    def cell(n, k):
        mean, low, high = stats.interval(share[n, k], 0, 1); p = f", p {chance(corrected[n, k])}" if tests else ""
        return f"{percent(mean)} ({between(low, high)}{p})"
    head = ["Player", *(f"{k} players, equal share {percent(1 / k)}" for k in runs)]
    rows = [[f"**{n}**", *(cell(n, k) for k in runs)] for n in order]
    score = [[n, *(f"{points(data[k][1], names.index(n)):.1f}" for k in runs)] for n in order]
    pairs = [(a, b, k) for a, b in versus for k in runs]; gaps = {q: [x - y for x, y in zip(share[q[0], q[2]], share[q[1], q[2]])] for q in pairs}
    found = []
    for (a, b, k), p in zip(pairs, stats.holm([stats.p_value(gaps[q], 0) for q in pairs])):
        mean, low, high = stats.interval(gaps[a, b, k]); found.append([f"{a} minus {b}", str(k), f"{100 * mean:+.1f} points", between(low, high), chance(p)])
    size = " ".join(f"{k} players: {len(d):,} decks, {sum(map(len, d)):,} games." for k, (_, d) in data.items())
    return {f"{name}-size": size, f"{name}-shares": table(head, rows), f"{name}-points": table(["Average points", *(f"{k} players" for k in runs)], score), f"{name}-differences": table(["Win share", "Players", "Difference", "95% interval", "Corrected p"], found)}


def duels():
    names, decks = load("tournament-2"); masters, extra = load("master-2")
    pairs = list(combinations(range(len(names)), 2)); samples = {(names[a], names[b]): stats.head_to_head(decks, a, b) for a, b in pairs}
    order = sorted(names, key=lambda n: -fmean(fmean(s) if a == n else 1 - fmean(s) for (a, b), s in samples.items() if n in (a, b)))
    cell = lambda a, b: "" if a == b else percent(fmean(samples[a, b]) if (a, b) in samples else 1 - fmean(samples[b, a]))
    planned = {("expert", n): samples["expert", n] for n in ("instinct", "loner", "spender", "realist")}
    planned["master", "expert"] = stats.head_to_head(extra, masters.index("master"), masters.index("expert"))
    rows = []
    for (a, b), p in zip(planned, stats.holm([stats.p_value(s, 0.5) for s in planned.values()])):
        mean, low, high = stats.interval(planned[a, b], 0, 1); rows.append([f"{a} against {b}", percent(mean), between(low, high), chance(p)])
    others = []
    for (a, b), s in samples.items():
        if (a, b) in planned: continue
        if fmean(s) < 0.5: a, b, s = b, a, [1 - v for v in s]
        mean, low, high = stats.interval(s, 0, 1); others.append([f"{a} against {b}", percent(mean), between(low, high)])
    score = [[n, f"{points(decks, names.index(n)):.1f}"] for n in order]
    return {"duels-size": f"{len(decks):,} decks and {sum(map(len, decks)):,} games, plus {len(extra):,} decks and {sum(map(len, extra)):,} games for master.",
            "duels-matrix": table(["Row's win share", *order], [[f"**{a}**", *(cell(a, b) for b in order)] for a in order]),
            "duels-tests": table(["Pairing", "Win share", "95% interval", "Corrected p"], rows), "duels-others": table(["Other pairings", "Win share", "95% interval"], others),
            "duels-points": table(["Player", "Average points against the other five"], score)}


def ratio():
    """Wins of each player for every 100 wins of expert, at the same tables."""
    data = {k: load(run) for k, run in EXPERTS.items()}; mean = lambda k, n: fmean(wins(data[k][1], data[k][0].index(n)))
    return {"experts-ratio": table([RATIO, *(f"{k} players" for k in data)], [[n, *(f"{100 * mean(k, n) / mean(k, 'expert'):.0f}" for k in data)] for n in ("spender", "loner", "instinct", "balanced")])}


def everything():
    return {**duels(), **ratio(), **mixed(EXPERTS, "experts", False, [("expert", "instinct"), ("expert", "loner"), ("expert", "spender")]), **mixed(SIMPLE, "simple", True, [("builder", "blocker")])}


def page():
    """The same results as numbers, for the site."""
    part = lambda samples: dict(zip(("share", "low", "high"), (round(v, 5) for v in stats.interval(samples, 0, 1))))
    def sizes(runs): return [{"players": k, "decks": len(d), "games": sum(map(len, d)), "shares": {n: part(wins(d, e)) for e, n in enumerate(names)}} for k, run in runs.items() for names, d in [load(run)]]
    names, decks = load("tournament-2"); masters, extra = load("master-2")
    pairs = [{"a": names[a], "b": names[b], **part(stats.head_to_head(decks, a, b))} for a, b in combinations(range(len(names)), 2)]
    pairs.append({"a": "master", "b": "expert", **part(stats.head_to_head(extra, masters.index("master"), masters.index("expert")))})
    return {"format": "table-results/1", "sources": [f"results/{r}.json" for r in RUNS], "duels": {"games": sum(map(len, decks)) + sum(map(len, extra)), "decks": len(decks), "agents": names, "pairs": pairs, "points": {n: round(points(decks, e), 2) for e, n in enumerate(names)}}, "experts": sizes(EXPERTS), "simple": sizes(SIMPLE)}


if __name__ == "__main__":
    parts = everything()
    if sys.argv[1:] == ["write"]:
        DOCUMENT.write_text(fill(DOCUMENT.read_text("utf8"), parts), "utf8", newline="\n"); print(f"wrote {DOCUMENT.name}")
        PAGE.write_text(json.dumps(page(), indent=1) + "\n", "utf8", newline="\n"); print(f"wrote {PAGE.name}")
    else:
        for name, content in parts.items(): print(f"\n{name}\n\n{content}")
