"""Writes the tables of docs/findings-1.md and the numbers of the results page from the finished runs, as fixed in docs/analysis-plan-1.md.

python analysis/first_results.py          print the tables
python analysis/first_results.py write    put them into the document, and write data/site/first-results.json
"""
import json, math, sys
from itertools import combinations
from pathlib import Path
from statistics import fmean

import stats

ROOT = Path(__file__).resolve().parent.parent
DOCUMENT = ROOT / "docs/findings-1.md"
PAGE = ROOT / "data/site/first-results.json"


def percent(value): return f"{100 * value:.1f}%"
def between(low, high): return f"{math.floor(1000 * low) / 10:.1f} to {math.ceil(1000 * high) / 10:.1f}"  # Rounded outward, so 99.98% is not shown as certain.
def chance(p): return "< 0.001" if p < 0.001 else f"{p:.3f}"
def table(head, rows): return "\n".join(["| " + " | ".join(r) + " |" for r in [head, ["---"] * len(head), *rows]])


def tournament():
    manifest, decks = stats.load(ROOT / "results/tournament-1.json")
    names = [a["name"] for a in manifest["agents"]]
    pairs = list(combinations(range(len(names)), 2))
    samples = {(a, b): stats.head_to_head(decks, a, b) for a, b in pairs}
    corrected = dict(zip(pairs, stats.holm([stats.p_value(samples[p], 0.5) for p in pairs])))
    order = sorted(range(len(names)), key=lambda e: -fmean(fmean(s) if a == e else 1 - fmean(s) for (a, b), s in samples.items() if e in (a, b)))

    def cell(a, b):
        if a == b: return ""
        return percent(fmean(samples[a, b]) if a < b else 1 - fmean(samples[b, a]))
    matrix = table(["Row's win share", *(names[b] for b in order)], [[f"**{names[a]}**", *(cell(a, b) for b in order)] for a in order])

    rows = []
    for a, b in sorted(pairs, key=lambda p: -abs(fmean(samples[p]) - 0.5)):
        first, second = (a, b) if fmean(samples[a, b]) >= 0.5 else (b, a)
        mean, low, high = stats.interval(samples[a, b] if first == a else [1 - s for s in samples[a, b]], 0, 1)
        rows.append([f"{names[first]} against {names[second]}", percent(mean), between(low, high), chance(corrected[a, b])])
    details = table(["Pairing", "Win share", "95% interval", "Corrected p"], rows)

    rated = [e for e in order if names[e] != "random"]
    found = stats.ratings(decks, rated)
    ratings = table(["Agent", "Rating", "95% interval"], [[names[e], f"{found[e][0]:+.0f}", f"{found[e][1]:+.0f} to {found[e][2]:+.0f}"] for e in sorted(rated, key=lambda e: -found[e][0])])
    misses = [(abs(gap := fmean(samples[a, b]) - stats.expected_share(found[a][0] - found[b][0])), names[a], names[b], gap) for a, b in pairs if a in found and b in found]
    worst = max(misses)
    fit = f"Largest difference between a pairing's real win share and the one its ratings predict: {100 * worst[0]:.1f} points ({worst[1]} against {worst[2]})."

    games = [g for d in decks for g in d]
    size = f"{len(decks):,} decks, {len(games):,} games. {percent(fmean(len(set(g['scores'])) == 1 for g in games))} of the games were tied."
    points = [[names[e], f"{fmean(g['scores'][g['seats'].index(e)] for g in games if e in g['seats'] and names.index('random') not in g['seats']):.1f}"] for e in rated]
    return {"tournament-size": size, "matrix": matrix, "pairings": details, "ratings": ratings, "fit": fit, "points": table(["Agent", "Average points against the other four"], points)}


SEATS = [("random", 2), ("greedy", 2), ("balanced", 2), ("balanced", 3), ("balanced", 4), ("balanced", 5)]


def seats():
    runs = {(name, k): stats.load(ROOT / f"results/seats-{name}-{k}.json")[1] for name, k in SEATS}
    first = {key: stats.seat_shares(decks, 0) for key, decks in runs.items()}
    corrected = stats.holm([stats.p_value(first[key], 1 / key[1]) for key in SEATS])
    rows = []
    for key, p in zip(SEATS, corrected):
        name, k = key; mean, low, high = stats.interval(first[key], 0, 1)
        others = ", ".join(percent(fmean(stats.seat_shares(runs[key], seat))) for seat in range(1, k))
        rows.append([name, str(k), percent(1 / k), percent(mean), between(low, high), f"{mean * k:.3f} ({low * k:.3f} to {high * k:.3f})", others, chance(p)])
    main = table(["Agent", "Players", "Equal share", "First seat", "95% interval", "Relative to equal", "Other seats in order", "Corrected p"], rows)

    pairs = [("greedy", "random"), ("balanced", "random"), ("balanced", "greedy")]
    differences = [[x - y for x, y in zip(first[a, 2], first[b, 2])] for a, b in pairs]
    corrected = stats.holm([stats.p_value(d, 0) for d in differences])
    rows = []
    for (a, b), d, p in zip(pairs, differences, corrected):
        mean, low, high = stats.interval(d); rows.append([f"{a} minus {b}", f"{100 * mean:+.1f} points", between(low, high), chance(p)])
    games = sum(len(d) for decks in runs.values() for d in decks)
    lead = [[name, str(k), f"{fmean(g['scores'][0] - fmean(g['scores'][1:]) for d in runs[name, k] for g in d):+.2f}"] for name, k in SEATS]
    return {"seats-size": f"{len(first['random', 2]):,} decks per row, {games:,} games in all.", "seats": main, "skill": table(["First-seat win share", "Difference", "95% interval", "Corrected p"], rows),
            "lead": table(["Agent", "Players", "First seat's points minus the average of the others"], lead)}


def page():
    """The same results as numbers, for the site."""
    manifest, decks = stats.load(ROOT / "results/tournament-1.json")
    names = [a["name"] for a in manifest["agents"]]
    part = lambda samples: dict(zip(("share", "low", "high"), (round(v, 5) for v in stats.interval(samples, 0, 1))))
    pairs = [{"a": names[a], "b": names[b], **part(stats.head_to_head(decks, a, b))} for a, b in combinations(range(len(names)), 2)]
    mean = lambda n: fmean(p["share"] if p["a"] == n else 1 - p["share"] for p in pairs if n in (p["a"], p["b"]))
    games = [g for d in decks for g in d]; random = names.index("random")
    points = lambda e: round(fmean(g["scores"][g["seats"].index(e)] for g in games if e in g["seats"] and random not in g["seats"]), 2)
    rows = []
    for name, k in SEATS:
        seat_decks = stats.load(ROOT / f"results/seats-{name}-{k}.json")[1]
        rows.append({"agent": name, "players": k, "decks": len(seat_decks), "games": sum(map(len, seat_decks)), "seats": [part(stats.seat_shares(seat_decks, s)) for s in range(k)]})
    return {"format": "first-results/1", "sources": ["results/tournament-1.json", *(f"results/seats-{n}-{k}.json" for n, k in SEATS)],
            "tournament": {"decks": len(decks), "games": len(games), "agents": sorted(names, key=mean, reverse=True), "pairs": pairs, "points": {n: points(e) for e, n in enumerate(names) if e != random}}, "seats": rows}


def fill(text, parts):
    for name, content in parts.items():
        start, end = f"<!-- {name} -->\n", f"\n<!-- /{name} -->"
        if text.count(start) != 1 or text.count(end) != 1: raise ValueError(f"{DOCUMENT.name} needs one place for {name}")
        head, rest = text.split(start); text = head + start + content + end + rest.split(end)[1]
    return text


if __name__ == "__main__":
    parts = {**tournament(), **seats()}
    if sys.argv[1:] == ["write"]:
        DOCUMENT.write_text(fill(DOCUMENT.read_text("utf8"), parts), "utf8", newline="\n"); print(f"wrote {DOCUMENT.name}")
        PAGE.parent.mkdir(exist_ok=True); PAGE.write_text(json.dumps(page(), indent=1) + "\n", "utf8", newline="\n"); print(f"wrote {PAGE.name}")
    else:
        for name, content in parts.items(): print(f"\n{name}\n\n{content}")
