import unittest

import first_results as r


class Findings(unittest.TestCase):
    @unittest.skipUnless((r.ROOT / "results/raw/tournament-1.jsonl").exists(), "the raw games are only on the computer that ran them")
    def test_document_matches_the_data(self):
        text = r.DOCUMENT.read_text("utf8"); self.assertEqual(r.fill(text, {**r.tournament(), **r.seats()}), text)

    def test_fill(self):
        self.assertEqual(r.fill("a\n<!-- x -->\nold\n<!-- /x -->\nb", {"x": "new"}), "a\n<!-- x -->\nnew\n<!-- /x -->\nb")
        with self.assertRaises(ValueError): r.fill("no place", {"x": "new"})
        self.assertEqual(r.between(0.99983, 1), "99.9 to 100.0")


if __name__ == "__main__": unittest.main()
