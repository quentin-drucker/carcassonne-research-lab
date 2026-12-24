"""Worked positions and deterministic complete-game replays."""

from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import random
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from check import check_record
from rules import Position, Rules, RuleViolation, state_hash, win_credits


RULES = Rules()
CAP = "city-cap"
CURVE = "road-curve"
STRAIGHT = "road-straight"
JUNCTION = "road-junction"
MONASTERY = "monastery"
MONASTERY_ROAD = "monastery-road"
START = RULES.start_tile


def fixture(tiles, claims=(), players=2):
    """Set the board and claims described by a worked example."""
    position = Position(players, RULES)
    position.board = {(x, y): (tile, rotation) for x, y, tile, rotation in tiles}
    for (x, y), (tile, rotation) in position.board.items():
        edges = RULES.tiles[tile][rotation].edges
        assert all(edges[side] == edge for side, edge in position.touching_edges(x, y).items())
    for x, y, segment, player in claims:
        assert segment in position.tile_at((x, y)).segments
        assert not any(node[:2] == (x, y) for node in position.meeples)
        position.meeples[x, y, segment] = player
        position.supply[player] -= 1
    return position


def feature_at(position, x, y, segment):
    return next(feature for feature in position.features() if (x, y, segment) in feature.nodes)


class WorkedExamples(unittest.TestCase):
    def test_X1_F1_G2_road_between_junctions(self):
        position = fixture(
            [(0, 0, JUNCTION, 0), (1, 0, STRAIGHT, 1), (2, 0, STRAIGHT, 1)],
            [(1, 0, "r0", 0)],
        )
        position.play(JUNCTION, 3, 0, 0)
        road = feature_at(position, 0, 0, "r0")
        self.assertEqual((road.complete, road.tiles, position.scores), (True, 4, [4, 0]))

    def test_X2_F1_G2_four_curves(self):
        position = fixture(
            [(1, 0, CURVE, 1), (1, 1, CURVE, 0), (0, 1, CURVE, 3)],
            [(0, 1, "r0", 0)],
        )
        position.play(CURVE, 0, 0, 2)
        self.assertEqual(position.scores, [4, 0])
        self.assertTrue(feature_at(position, 0, 0, "r0").complete)

    def test_X3_F1_G7_both_ends_at_one_junction(self):
        position = fixture(
            [(0, 0, JUNCTION, 2), (1, 0, CURVE, 1), (0, 1, CURVE, 3)],
            [(0, 1, "r0", 0)],
        )
        position.play(CURVE, 1, 1, 0)
        road = feature_at(position, 1, 1, "r0")
        self.assertEqual((road.complete, road.tiles, len(road.nodes)), (True, 4, 5))
        self.assertEqual(position.scores, [4, 0])

    def test_X4_F2_G3_two_caps(self):
        position = fixture([(0, 0, CAP, 0)], [(0, 0, "c0", 0)])
        position.play(CAP, 0, 1, 2)
        self.assertEqual(position.scores, [4, 0])
        self.assertTrue(feature_at(position, 0, 1, "c0").complete)

    def test_X5_G3_completed_three_tile_city_with_pennant(self):
        position = fixture(
            [(0, 0, CAP, 1), (1, 0, "city-band-pennant", 0)], [(0, 0, "c0", 0)]
        )
        position.play(CAP, 2, 0, 3)
        self.assertEqual(position.scores, [8, 0])

    def test_X6_E3_unfinished_three_tile_city_with_pennant(self):
        position = fixture(
            [(0, 0, CAP, 1), (1, 0, "city-band-pennant", 0), (2, 0, "city-corner", 0)],
            [(0, 0, "c0", 0)],
        )
        self.assertFalse(feature_at(position, 0, 0, "c0").complete)
        position.finish()
        self.assertEqual(position.scores, [4, 0])

    def test_X7_G7_two_city_segments_on_the_same_tile(self):
        position = fixture(
            [(0, 0, "city-caps-adjacent", 0), (0, 1, "city-corner", 2),
             (1, 0, "city-corner", 0)],
            [(0, 0, "c0", 0)],
        )
        position.play("city-corner", 1, 1, 3)
        city = feature_at(position, 0, 0, "c0")
        self.assertIn((0, 0, "c1"), city.nodes)
        self.assertEqual((len(city.nodes), city.tiles, position.scores), (5, 4, [8, 0]))

    def five_tile_city(self, claims):
        position = fixture(
            [(0, 0, CAP, 1), (1, 0, "city-corner", 0), (1, 1, "city-corner", 2),
             (1, 2, MONASTERY, 0), (2, 2, CAP, 2)],
            claims,
        )
        position.play("city-corner", 2, 1, 0)
        return position

    def test_X8_G5_G8_city_majority_tie(self):
        position = self.five_tile_city([(0, 0, "c0", 0), (2, 2, "c0", 1)])
        self.assertEqual((position.scores, position.supply, position.meeples), ([10, 10], [7, 7], {}))

    def test_X9_G5_G6_G8_city_majority_returns_losing_meeple(self):
        position = self.five_tile_city([(0, 0, "c0", 0), (1, 0, "c0", 0), (2, 2, "c0", 1)])
        self.assertEqual((position.scores, position.supply, position.meeples), ([10, 0], [7, 7], {}))

    def test_X10_M3_M4_merge_two_claimed_open_roads(self):
        position = fixture(
            [(0, 0, STRAIGHT, 1), (2, 0, STRAIGHT, 1)]
            + [(x, 1, MONASTERY, 0) for x in range(3)],
            [(0, 0, "r0", 0), (2, 0, "r0", 1)],
        )
        with self.assertRaisesRegex(RuleViolation, "occupied") as error:
            position.play(STRAIGHT, 1, 0, 1, "r0")
        self.assertEqual(error.exception.rule, "M3")
        self.assertNotIn((1, 0), position.board)
        position.play(STRAIGHT, 1, 0, 1)
        road = feature_at(position, 1, 0, "r0")
        self.assertEqual((road.complete, position._counts(road)), (False, [1, 1]))

    def test_X11_M1_G6_empty_supply_and_unclaimed_completion(self):
        position = fixture(
            [(-1, 0, CAP, 0)] + [(x, 0, STRAIGHT, 0) for x in range(7)],
            [(x, 0, "r0", 0) for x in range(7)],
        )
        with self.assertRaises(RuleViolation) as error:
            position.play(CAP, -1, 1, 2, "c0")
        self.assertEqual(error.exception.rule, "M1")
        position.play(CAP, -1, 1, 2)
        self.assertEqual((position.scores, position.supply), ([0, 0], [0, 7]))

    def test_X12_M5_M6_claim_during_completion(self):
        position = fixture([(0, 0, CAP, 0)])
        position.play(CAP, 0, 1, 2, "c0")
        self.assertEqual((position.scores, position.supply, position.meeples), ([4, 0], [7, 7], {}))
        with self.assertRaises(RuleViolation) as error:
            position.play(CAP, 0, 1, 2, "f0")
        self.assertEqual(error.exception.rule, "T2")

    def test_X13_M1_M6_supply_checked_before_return(self):
        position = fixture(
            [(-1, 0, CAP, 0)] + [(x, 0, STRAIGHT, 0) for x in range(6)],
            [(-1, 0, "c0", 0)] + [(x, 0, "r0", 0) for x in range(6)],
        )
        with self.assertRaises(RuleViolation) as error:
            position.play(CAP, -1, 1, 2, "f0")
        self.assertEqual(error.exception.rule, "M1")
        position.play(CAP, -1, 1, 2)
        self.assertEqual((position.scores, position.supply), ([4, 0], [1, 7]))

    def test_X14_F3_G4_eighth_neighbor_scores_for_monastery_owner(self):
        position = fixture(
            [(0, 0, MONASTERY, 0), (0, 1, CAP, 0), (1, 0, CAP, 1), (0, -1, CAP, 2),
             (-1, 0, CAP, 3), (1, 1, MONASTERY, 0), (-1, 1, MONASTERY, 0),
             (-1, -1, MONASTERY, 0)],
            [(0, 0, "m", 0)],
        )
        position.turn = 1
        position.play(CAP, 1, -1, 1)
        self.assertEqual(position.scores, [9, 0])
        self.assertTrue(feature_at(position, 0, 0, "m").complete)

    def test_X15_G1_one_tile_completes_three_features(self):
        position = fixture(
            [(0, 1, CAP, 2), (-1, 0, CAP, 1), (1, 0, MONASTERY_ROAD, 1),
             (0, -1, MONASTERY_ROAD, 2), (1, 1, CAP, 0), (2, 0, CAP, 1),
             (2, -1, MONASTERY, 0), (2, 1, MONASTERY, 0), (1, -1, MONASTERY, 0),
             (-1, 1, MONASTERY, 0)],
            [(0, 1, "c0", 0), (0, -1, "r0", 1), (1, 0, "m", 2)],
            players=3,
        )
        position.play("city-corner-road", 0, 0, 0)
        self.assertEqual((position.scores, position.supply), ([6, 3, 9], [7, 7, 7]))

    def test_X16_E4_monastery_with_five_neighbors(self):
        position = fixture(
            [(0, 0, MONASTERY, 0), (0, 1, CAP, 0), (1, 0, CAP, 1),
             (0, -1, CAP, 2), (-1, 0, CAP, 3), (1, 1, MONASTERY, 0)],
            [(0, 0, "m", 0)],
        )
        position.finish()
        self.assertEqual(position.scores, [6, 0])

    def test_X17_E5_two_completed_cities_and_one_unfinished(self):
        position = fixture(
            [(x, 0, CAP, 0) for x in range(3)] + [(x, 1, CAP, 2) for x in range(2)],
            [(2, 0, "f0", 0)],
        )
        position.finish()
        self.assertEqual(position.scores, [6, 0])

    def test_X18_E5_same_city_borders_one_field_on_three_tiles(self):
        position = fixture(
            [(0, 0, CAP, 1), (1, 0, "city-band", 0), (2, 0, CAP, 3)]
            + [(x, 1, MONASTERY, 0) for x in range(3)],
            [(1, 0, "f0", 0)],
        )
        field = feature_at(position, 1, 0, "f0")
        self.assertTrue({(x, 0, "f0") for x in range(3)}.issubset(field.nodes))
        position.finish()
        self.assertEqual(position.scores, [3, 0])

    def test_X19_E6_same_city_scores_for_two_fields(self):
        position = fixture(
            [(0, 0, CAP, 0), (0, 1, CAP, 2)], [(0, 0, "f0", 0), (0, 1, "f0", 1)]
        )
        position.finish()
        self.assertEqual(position.scores, [3, 3])

    def test_X20_E7_G5_field_majority_tie(self):
        position = fixture(
            [(-1, 0, CAP, 0), (-1, 1, CAP, 2), (1, 0, MONASTERY, 0),
             (0, -1, MONASTERY, 0), (0, 1, MONASTERY, 0)],
            [(-1, 0, "f0", 0), (1, 0, "f0", 0), (0, -1, "f0", 1), (0, 1, "f0", 1)],
        )
        position.play(MONASTERY, 0, 0, 0)
        position.finish()
        self.assertEqual((position.scores, position.supply), ([3, 3], [7, 7]))

    def test_X21_T5_E1_last_draw_unplaceable(self):
        rules, record = blocked_last_draw()
        self.assertEqual(check_record(record, rules=rules)[0], [])

    def test_X22_E8_three_tied_winners(self):
        self.assertEqual([str(credit) for credit in win_credits([10, 7, 10, 10])],
                         ["1/3", "0", "1/3", "1/3"])


def blocked_last_draw():
    """Use a two-draw fixture whose first draw closes the only open city side."""
    rules = Rules()
    last = "city-full-pennant"
    rules.deck_counts = Counter([CAP, last])
    position = Position(2, rules)
    position.play(CAP, 0, 1, 2, "f0")
    turn = {
        "player": 0, "discarded": [], "tile": CAP, "x": 0, "y": 1, "rotation": 2,
        "meeple": "f0", "stateHash": state_hash(position.state(1)),
    }
    position.finish()
    assert position.scores == [3, 0]
    record = {
        "format": "game-record/1", "ruleset": "base-v1",
        "seeds": {"tiles": 0, "agents": [0, 0]},
        "agents": [{"name": "fixture", "version": 1}] * 2,
        "deck": [CAP, last], "turns": [turn], "endDiscards": [last],
        "finalScores": [3, 0], "finalHash": state_hash(position.state(0)),
    }
    return rules, record


def random_game(seed, players, prefix=()):
    rng = random.Random(seed)
    position = Position(players, RULES)
    remainder = list(RULES.deck_counts.elements())
    for tile, *_ in prefix:
        remainder.remove(tile)
    rng.shuffle(remainder)
    deck = [tile for tile, *_ in prefix] + remainder
    turns = []
    discarded = []
    for index, tile in enumerate(deck):
        placements = list(position.legal_placements(tile))
        if not placements:
            discarded.append(tile)
            continue
        player = position.player
        if index < len(prefix):
            _, x, y, rotation, meeple = prefix[index]
        else:
            x, y, rotation = rng.choice(placements)
            names = list(RULES.tiles[tile][rotation].segments)
            meeple = rng.choice(names) if position.supply[player] and rng.random() < 0.7 else None
        try:
            features = position.play(tile, x, y, rotation, meeple)
        except RuleViolation as error:
            if index < len(prefix) or error.rule != "M3":
                raise
            meeple = None
            features = position.play(tile, x, y, rotation)
        turns.append({
            "player": player, "tile": tile, "x": x, "y": y, "rotation": rotation,
            "discarded": discarded, "meeple": meeple,
            "stateHash": state_hash(position.state(len(deck) - index - 1, features)),
        })
        discarded = []
    features = position.finish()
    return {
        "format": "game-record/1", "ruleset": "base-v1",
        "seeds": {"tiles": seed, "agents": [seed] * players},
        "agents": [{"name": "random", "version": 1} for _ in range(players)],
        "deck": deck, "turns": turns, "endDiscards": discarded,
        "finalScores": position.scores, "finalHash": state_hash(position.state(0, features)),
    }


class RecordTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.record = random_game(23, 2, [(STRAIGHT, 1, 0, 1, "r0"), (STRAIGHT, 2, 0, 1, None)])

    def test_50_complete_random_games(self):
        for seed in range(50):
            players = 2 + seed % 4
            with self.subTest(seed=seed, players=players):
                record = random_game(seed, players)
                self.assertEqual(check_record(record, rules=RULES)[0], [])

    def test_F5_E2_rotated_road_field_ports_and_unfinished_road_points(self):
        position = Position(2, RULES)
        position.play(STRAIGHT, 1, 0, 1, "r0")
        self.assertEqual(feature_at(position, 0, 0, "f0").nodes, ((0, 0, "f0"), (1, 0, "f1")))
        self.assertEqual(feature_at(position, 0, 0, "f1").nodes, ((0, 0, "f1"), (1, 0, "f0")))
        self.assertEqual(position.scores, [0, 0])
        position.finish()
        self.assertEqual((position.scores, position.supply), ([2, 0], [7, 7]))

    def test_initial_state_format(self):
        state = Position(2, RULES).state(71)
        expected_features = [
            {
                "kind": kind, "x": 0, "y": 0, "segment": segment, "tiles": 1,
                "pennants": 0, "complete": False, "completedCities": 0, "meeples": [0, 0],
            }
            for kind, segment in [("city", "c0"), ("field", "f0"), ("field", "f1"), ("road", "r0")]
        ]
        self.assertEqual(state, {
            "format": "turn-state/1", "turn": 0, "final": False, "deckLeft": 71,
            "scores": [0, 0], "supply": [7, 7], "meeples": [], "features": expected_features,
            "tiles": [{"x": 0, "y": 0, "tile": "city-cap-road-straight", "rotation": 0}],
        })

    def test_T5_skipped_playable_tile(self):
        record = deepcopy(self.record)
        skipped = record["turns"].pop(0)["tile"]
        record["turns"][0]["discarded"].insert(0, skipped)
        issues, _ = check_record(record, rules=RULES)
        self.assertIn((1, "T5"), [(issue.turn, issue.rule) for issue in issues])

    def test_T4_illegal_rotation(self):
        record = deepcopy(self.record)
        record["turns"][0]["rotation"] = 4
        issues, _ = check_record(record, rules=RULES)
        self.assertEqual([(issue.turn, issue.rule) for issue in issues], [(1, "T4")])

    def test_T3_mismatched_side(self):
        record = deepcopy(self.record)
        record["turns"][0]["rotation"] = 0  # the road now runs north to south, so a field meets the start's road
        issues, _ = check_record(record, rules=RULES)
        self.assertEqual([(issue.turn, issue.rule) for issue in issues], [(1, "T3")])

    def test_M3_illegal_meeple_on_occupied_feature(self):
        record = deepcopy(self.record)
        record["turns"][1]["meeple"] = "r0"
        issues, _ = check_record(record, rules=RULES)
        self.assertEqual([(issue.turn, issue.rule) for issue in issues], [(2, "M3")])

    def test_wrong_midgame_hash_replay_continues(self):
        record = deepcopy(self.record)
        record["turns"][10]["stateHash"] = "0" * 64
        record["turns"][20]["stateHash"] = "1" * 64
        issues, state = check_record(record, 21, RULES)
        self.assertEqual([(issue.turn, issue.rule) for issue in issues],
                         [(11, "STATE_HASH"), (21, "STATE_HASH")])
        self.assertEqual(state_hash(state), self.record["turns"][20]["stateHash"])

    def test_wrong_final_score_and_hash(self):
        record = deepcopy(self.record)
        record["finalScores"][0] += 1
        record["finalHash"] = "0" * 64
        issues, _ = check_record(record, rules=RULES)
        self.assertEqual([issue.rule for issue in issues], ["FINAL_SCORES", "FINAL_HASH"])

    def test_S3_T1_wrong_player_and_draw_order(self):
        record = deepcopy(self.record)
        record["turns"][0]["player"] = 1
        different = next(index for index, tile in enumerate(record["deck"]) if tile != STRAIGHT)
        record["deck"][0], record["deck"][different] = record["deck"][different], record["deck"][0]
        issues, _ = check_record(record, rules=RULES)
        self.assertEqual([issue.rule for issue in issues], ["S3", "T1", "T1"])

    def test_E1_undrawn_tiles(self):
        record = deepcopy(self.record)
        record["turns"] = record["turns"][:1]
        record["endDiscards"] = []
        issues, _ = check_record(record, rules=RULES)
        self.assertEqual([(issue.turn, issue.rule) for issue in issues], [(2, "E1")])

    def test_T5_unplaceable_tile_played(self):
        rules, record = blocked_last_draw()
        last = record["endDiscards"].pop()
        record["turns"].append({
            "player": len(record["turns"]) % 2, "discarded": [], "tile": last,
            "x": 0, "y": 0, "rotation": 0, "meeple": None, "stateHash": "0" * 64,
        })
        issues, _ = check_record(record, rules=rules)
        self.assertEqual([issue.rule for issue in issues], ["T2", "T5"])

    def test_ruleset_rejects_unimplemented_choice(self):
        read_text = Path.read_text

        def modified_rules(path, *args, **kwargs):
            contents = read_text(path, *args, **kwargs)
            if path.parent.name == "rulesets":
                settings = json.loads(contents)
                settings["unplaceableTile"] = "bottom-of-stack"
                return json.dumps(settings)
            return contents

        with patch.object(Path, "read_text", modified_rules):
            with self.assertRaisesRegex(RuleViolation, "unsupported"):
                Rules()

    def test_cli_jsonl_and_states_even_after_a_mismatch(self):
        record = deepcopy(self.record)
        record["turns"][0]["stateHash"] = "0" * 64
        with TemporaryDirectory() as directory:
            path = Path(directory) / "games.jsonl"
            path.write_text(json.dumps(self.record) + "\n" + json.dumps(record) + "\n", encoding="utf-8")
            cli = [sys.executable, str(Path(__file__).with_name("check.py")), str(path)]
            result = subprocess.run(cli + ["--states", "2", "2"], capture_output=True, text=True)
            self.assertEqual(result.returncode, 1)
            self.assertIn("Game 2, turn 1, STATE_HASH", result.stderr)
            self.assertEqual(len(result.stderr.splitlines()), 1)
            self.assertEqual(state_hash(json.loads(result.stdout)), self.record["turns"][1]["stateHash"])
            path.write_text(json.dumps(self.record) + "\n", encoding="utf-8")
            result = subprocess.run(cli, capture_output=True, text=True)
            self.assertEqual((result.returncode, result.stderr), (0, ""))


if __name__ == "__main__":
    unittest.main()
