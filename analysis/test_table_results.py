import json, unittest

import first_results as r, table_results as t


class TableFindings(unittest.TestCase):
    @unittest.skipUnless((r.ROOT / "results/raw/experts-5.jsonl").exists(), "the raw games are only on the computer that ran them")
    def test_document_matches_the_data(self):
        text = t.DOCUMENT.read_text("utf8"); self.assertEqual(r.fill(text, t.everything()), text)
        self.assertEqual(json.loads(t.PAGE.read_text("utf8")), t.page())

    def test_page_and_document_agree(self):
        """Runs everywhere."""
        text, page = t.DOCUMENT.read_text("utf8"), json.loads(t.PAGE.read_text("utf8"))
        for p in page["duels"]["pairs"]:
            a, b, share = (p["a"], p["b"], p["share"]) if p["share"] >= 0.5 else (p["b"], p["a"], 1 - p["share"])
            self.assertIn(f"| {a} against {b} | {r.percent(share)} |", text)
        for part in ("experts", "simple"):
            for name in page[part][0]["shares"]:
                row = next(l for l in text.split(f"<!-- {part}-shares -->")[1].splitlines() if l.startswith(f"| **{name}** |"))
                for cell, size in zip(row.split("|")[2:], page[part]): self.assertTrue(cell.strip().startswith(r.percent(size["shares"][name]["share"]) + " "), (name, cell))

    def test_wins_split_ties_and_skip_absent_players(self):
        decks = [[{"seats": [0, 1], "scores": [5, 5]}, {"seats": [1, 0], "scores": [3, 9]}, {"seats": [1, 2], "scores": [9, 1]}]]
        self.assertEqual(t.wins(decks, 0), [0.75]); self.assertEqual(t.wins(decks, 2), [0]); self.assertEqual(t.points(decks, 0), 7)


if __name__ == "__main__": unittest.main()
