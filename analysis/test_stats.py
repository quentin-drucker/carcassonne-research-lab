"""Checks the statistics on made-up data whose right answer is known."""
import hashlib, json, random, tempfile, unittest
from itertools import combinations
from pathlib import Path
from statistics import fmean

import stats


def game(deck, seats, result):
    """`result` is the first seat's share: 1, 0.5 or 0."""
    return {"deck": deck, "seats": list(seats), "scores": {1: [2, 1], 0.5: [1, 1], 0: [1, 2]}[result]}


def play(rng, share, luck=None):
    """A result whose average is `share`, with some ties. `luck` lets games of one deck share their fate."""
    tie = 0.4 * min(share, 1 - share); u = rng.random() if luck is None else luck
    return 1 if u < share - tie / 2 else 0.5 if u < share + tie / 2 else 0


class Basics(unittest.TestCase):
    def test_ties_split_the_win(self):
        self.assertEqual(stats.shares([5, 7]), [0, 1]); self.assertEqual(stats.shares([7, 7]), [0.5, 0.5])
        self.assertEqual(stats.shares([9, 3, 9, 9]), [1 / 3, 0, 1 / 3, 1 / 3])

    def test_interval_by_hand(self):
        mean, low, high = stats.interval([0, 1] * 50)  # Variance 25/99, so the error is sqrt(25/99/100) = 0.050252.
        self.assertEqual(mean, 0.5); self.assertAlmostEqual(high - 0.5, 1.959964 * 0.0502519, 5); self.assertAlmostEqual(0.5 - low, high - 0.5)
        with self.assertRaises(ValueError): stats.interval([0, 1] * 14)

    def test_winning_everything_is_not_certainty(self):
        mean, low, high = stats.interval([1.0] * 100, 0, 1)
        self.assertEqual((mean, high), (1, 1)); self.assertAlmostEqual(low, 0.05 ** 0.01)  # 0.97: chance 0.97 wins 100 times in 5% of cases.

    def test_holm_by_hand(self):
        for found, right in zip(stats.holm([0.01, 0.04, 0.03, 0.005]), [0.03, 0.06, 0.06, 0.02]): self.assertAlmostEqual(found, right)
        self.assertEqual(stats.holm([0.6, 0.9]), [1, 1])

    def test_load_checks_the_run(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder); (folder / "raw").mkdir()
            data = "".join(json.dumps(game(d, [0, 1], 1)) + "\n" for d in (4, 4, 5)).encode()
            (folder / "raw/x.jsonl").write_bytes(data)
            manifest = {"id": "x", "status": "final", "files": [{"path": "raw/x.jsonl", "sha256": hashlib.sha256(data).hexdigest()}]}
            save = lambda m: (folder / "x.json").write_text(json.dumps(m))
            save(manifest); self.assertEqual([len(d) for d in stats.load(folder / "x.json")[1]], [2, 1])
            save({**manifest, "status": "incomplete"}); self.assertRaises(ValueError, stats.load, folder / "x.json")
            save(manifest); (folder / "raw/x.jsonl").write_bytes(data.replace(b"[2, 1]", b"[1, 2]", 1))
            with self.assertRaisesRegex(ValueError, "checksum"): stats.load(folder / "x.json")


class KnownAnswers(unittest.TestCase):
    """The true value must lie inside 95% of the intervals. With 1,000 trials, 93% to 97% leaves room for chance."""

    def coverage(self, trial, trials=1000):
        rng = random.Random(1); hits = fmean(trial(rng) for _ in range(trials))
        return hits

    def test_correlated_games(self):
        def trial(rng, by_deck=True):
            decks = []
            for d in range(100):
                luck = rng.random(); decks.append([game(d, [0, 1], play(rng, 0.6, luck)) for _ in range(4)])  # Four games, one fate.
            samples = stats.seat_shares(decks, 0) if by_deck else [stats.shares(g["scores"])[0] for games in decks for g in games]
            _, low, high = stats.interval(samples, 0, 1); return low <= 0.6 <= high
        self.assertTrue(0.93 <= self.coverage(trial) <= 0.97)
        self.assertLess(self.coverage(lambda rng: trial(rng, False), 300), 0.8)  # Treating games as samples would be wrong.

    def test_false_alarms(self):
        def alarm(rng): return stats.p_value([play(rng, 0.5) for _ in range(100)], 0.5) < 0.05
        self.assertTrue(0.03 <= self.coverage(alarm) <= 0.07)
        def any_of_ten(rng): return min(stats.holm([stats.p_value([play(rng, 0.5) for _ in range(60)], 0.5) for _ in range(10)])) < 0.05
        self.assertLess(self.coverage(any_of_ten, 400), 0.08)

    def test_seats_and_entrants_are_told_apart(self):
        # Entrant 1 always beats entrant 0, and seat 0 wins only through it.
        decks = [[game(d, [0, 1], 0), game(d, [1, 0], 1), game(d, [2, 1], 0.5), game(d, [1, 2], 0.5)] for d in range(40)]
        self.assertEqual(set(stats.head_to_head(decks, 1, 0)), {1}); self.assertEqual(set(stats.head_to_head(decks, 0, 1)), {0}); self.assertEqual(set(stats.head_to_head(decks, 1, 2)), {0.5})
        self.assertEqual(set(stats.seat_shares(decks, 0)), {0.5})

    TRUE = {7: -120, 3: -30, 5: 30, 9: 120}

    def tournament(self, rng, decks=60):
        result = []
        for d in range(decks):
            games = []
            for a, b in combinations(self.TRUE, 2):
                share = stats.expected_share(self.TRUE[a] - self.TRUE[b]); luck = rng.random() if rng.random() < 0.5 else None
                games += [game(d, [a, b], play(rng, share, luck)), game(d, [b, a], 1 - play(rng, share, luck))]
            result.append(games)
        return result

    def test_ratings_recover_the_truth(self):
        found = stats.ratings(self.tournament(random.Random(2), 5000), list(self.TRUE))
        for e, true in self.TRUE.items(): self.assertAlmostEqual(found[e][0], true, delta=8)
        self.assertAlmostEqual(sum(r[0] for r in found.values()), 0)
        hits = dict.fromkeys(self.TRUE, 0); rng = random.Random(3)
        for _ in range(400):
            for e, (_, low, high) in stats.ratings(self.tournament(rng), list(self.TRUE)).items(): hits[e] += (low <= self.TRUE[e] <= high) / 400
        for share in hits.values(): self.assertTrue(0.915 <= share <= 0.985, hits)

    def test_two_players_by_hand(self):
        decks = [[game(d, [0, 1], 1 if d % 4 else 0)] for d in range(40)]  # 75% is 190.85 points of difference.
        found = stats.ratings(decks, [0, 1]); self.assertAlmostEqual(found[0][0] - found[1][0], 190.848, 2)

    def test_hopeless_entrant_has_no_rating(self):
        decks = [[game(d, [0, 1], d % 2), game(d, [2, 0], 0), game(d, [2, 1], 0)] for d in range(40)]
        with self.assertRaisesRegex(ValueError, "entrant 2 never took a point"): stats.ratings(decks, [0, 1, 2])
        self.assertAlmostEqual(stats.ratings(decks, [0, 1])[0][0], 0)


if __name__ == "__main__": unittest.main()
