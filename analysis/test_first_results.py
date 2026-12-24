import json, unittest

import first_results as r


class Findings(unittest.TestCase):
    @unittest.skipUnless((r.ROOT / "results/raw/tournament-1.jsonl").exists(), "the raw games are only on the computer that ran them")
    def test_document_matches_the_data(self):
        text = r.DOCUMENT.read_text("utf8"); self.assertEqual(r.fill(text, {**r.tournament(), **r.seats()}), text)
        self.assertEqual(json.loads(r.PAGE.read_text("utf8")), r.page())

    def test_page_and_document_agree(self):
        """Runs everywhere: both files are written from the raw games, by separate code."""
        text, page = r.DOCUMENT.read_text("utf8"), json.loads(r.PAGE.read_text("utf8"))
        for p in page["tournament"]["pairs"]:
            a, b, share, low, high = p["a"], p["b"], p["share"], p["low"], p["high"]
            if share < 0.5: a, b, share, low, high = b, a, 1 - share, 1 - high, 1 - low
            self.assertIn(f"| {a} against {b} | {r.percent(share)} |", text)
        for name, points in page["tournament"]["points"].items(): self.assertIn(f"| {name} | {points:.1f} |", text)
        for row in page["seats"]:
            first, *others = [r.percent(s["share"]) for s in row["seats"]]
            line = next(l for l in text.splitlines() if l.startswith(f"| {row['agent']} | {row['players']} | {r.percent(1 / row['players'])} |"))
            self.assertIn(f"| {first} |", line); self.assertIn(f"| {', '.join(others)} |", line)

    def test_fill(self):
        self.assertEqual(r.fill("a\n<!-- x -->\nold\n<!-- /x -->\nb", {"x": "new"}), "a\n<!-- x -->\nnew\n<!-- /x -->\nb")
        with self.assertRaises(ValueError): r.fill("no place", {"x": "new"})
        self.assertEqual(r.between(0.99983, 1), "99.9 to 100.0")


if __name__ == "__main__": unittest.main()
