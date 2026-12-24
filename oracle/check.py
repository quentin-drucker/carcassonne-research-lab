"""Replay game-record/1 JSONL against the independent rules."""

import argparse
from collections import Counter
from dataclasses import dataclass
import json
from pathlib import Path
import sys

if __package__:
    from .rules import Position, Rules, RuleViolation, state_hash
else:
    from rules import Position, Rules, RuleViolation, state_hash


@dataclass(frozen=True)
class Issue:
    turn: int
    rule: str
    message: str


def tile_list(value):
    return isinstance(value, list) and all(isinstance(tile, str) for tile in value)


def check_record(record, state_turn=None, rules=None):
    """Return diagnostics and, optionally, the state at a completed turn.

    The record provides the placements. After an illegal placement there is
    no board to compare, but seat and draw checks continue through the record.
    """
    issues = []
    snapshot = None

    def report(turn, rule, message):
        issues.append(Issue(turn, rule, message))

    if not isinstance(record, dict) or record.get("format") != "game-record/1":
        return [Issue(0, "FORMAT", "expected game-record/1")], None
    deck, turns, agents = (record.get(key) for key in ("deck", "turns", "agents"))
    if not tile_list(deck) or not isinstance(turns, list) or not isinstance(agents, list):
        return [Issue(0, "FORMAT", "expected deck, turns and agents arrays")], None
    try:
        ruleset = record.get("ruleset")
        if rules is None or ruleset != rules.settings["id"]:
            rules = Rules(ruleset)
        position = Position(len(agents), rules)
    except RuleViolation as error:
        return [Issue(0, error.rule, str(error))], None

    drawn = 0
    actual_counts = Counter(deck)
    if actual_counts != rules.deck_counts:
        missing = dict(rules.deck_counts - actual_counts)
        extra = dict(actual_counts - rules.deck_counts)
        report(0, "S1", f"wrong deck composition (missing {missing}, extra {extra})")

    def draw(tile, turn):
        nonlocal drawn
        if drawn >= len(deck):
            report(turn, "T1", f"drew {tile!r} after the deck was exhausted")
        elif deck[drawn] != tile:
            report(turn, "T1", f"draw {drawn + 1} expected {deck[drawn]!r}, got {tile!r}")
        drawn += 1

    def discard(tiles, turn):
        if not tile_list(tiles):
            report(turn, "FORMAT", "expected an array of discarded tile IDs")
            return
        for tile in tiles:
            draw(tile, turn)
            if tile not in rules.tiles:
                report(turn, "S1", f"unknown discarded tile {tile!r}")
            elif position is not None:
                placement = next(position.legal_placements(tile), None)
                if placement is not None:
                    report(turn, "T5", f"discarded playable tile {tile!r} (fits at {placement})")

    if state_turn == 0:
        snapshot = position.state(len(deck))

    for turn, move in enumerate(turns, 1):
        if not isinstance(move, dict):
            report(turn, "FORMAT", "expected a turn object")
            position = None
            continue
        player = move.get("player")
        expected_player = (turn - 1) % len(agents)
        if type(player) is not int or player != expected_player:
            report(turn, "S3", f"expected player {expected_player}, got {player!r}")
        discard(move.get("discarded"), turn)
        tile = move.get("tile")
        if not isinstance(tile, str):
            report(turn, "FORMAT", "expected a placed tile ID")
            position = None
            continue
        draw(tile, turn)
        if position is None:
            continue
        meeple = move.get("meeple")
        if "meeple" not in move or (meeple is not None and not isinstance(meeple, str)):
            report(turn, "M2", f"expected a segment name or null, got {meeple!r}")
            meeple = None
        placement = tile, move.get("x"), move.get("y"), move.get("rotation")
        try:
            features = position.play(*placement, meeple)
        except RuleViolation as error:
            report(turn, error.rule, str(error))
            if error.rule in {"M1", "M2", "M3"}:
                features = position.play(*placement)
            else:
                if tile in rules.tiles and next(position.legal_placements(tile), None) is None:
                    report(turn, "T5", f"unplaceable tile {tile!r} was played instead of discarded")
                position = None
                continue
        state = position.state(max(0, len(deck) - drawn), features)
        if state_turn == turn:
            snapshot = state
        expected_hash = state_hash(state)
        if move.get("stateHash") != expected_hash:
            report(turn, "STATE_HASH", f"expected {expected_hash}, got {move.get('stateHash')!r}")

    end_turn = len(turns) + 1
    discard(record.get("endDiscards"), end_turn)
    deck_left = max(0, len(deck) - drawn)
    if deck_left:
        report(end_turn, "E1", f"{deck_left} tiles left undrawn")
    if position is not None and deck_left == 0:
        features = position.finish()
        scores = record.get("finalScores")
        if (not isinstance(scores, list) or any(type(score) is not int for score in scores)
                or scores != position.scores):
            report(end_turn, "FINAL_SCORES", f"expected {position.scores}, got {scores!r}")
        expected_hash = state_hash(position.state(deck_left, features))
        if record.get("finalHash") != expected_hash:
            report(end_turn, "FINAL_HASH", f"expected {expected_hash}, got {record.get('finalHash')!r}")
    return issues, snapshot


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, metavar="FILE.jsonl")
    parser.add_argument(
        "--states", type=int, nargs=2, metavar=("GAME", "TURN"),
        help="print the state after a placement, or the starting state at turn 0",
    )
    args = parser.parse_args(argv)
    if args.states and (args.states[0] < 1 or args.states[1] < 0):
        parser.error("GAME starts at 1 and TURN starts at 0")

    failed = False
    snapshot = None
    try:
        with args.file.open(encoding="utf-8") as stream:
            for game, line in enumerate(stream, 1):
                try:
                    record = json.loads(line)
                except (ValueError, RecursionError) as error:
                    issues = [Issue(0, "FORMAT", f"invalid JSON: {error}")]
                else:
                    requested = args.states and args.states[0] == game
                    issues, state = check_record(record, args.states[1] if requested else None)
                    if requested:
                        snapshot = state
                for issue in issues:
                    print(f"Game {game}, turn {issue.turn}, {issue.rule}: {issue.message}", file=sys.stderr)
                    failed = True
    except (OSError, UnicodeError) as error:
        print(f"{args.file}: {error}", file=sys.stderr)
        return 1
    if args.states:
        if snapshot is None:
            print(f"Game {args.states[0]}, turn {args.states[1]}, STATE: state unavailable", file=sys.stderr)
            failed = True
        else:
            print(json.dumps(snapshot, sort_keys=True, separators=(",", ":")))
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
