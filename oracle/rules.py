"""Independent base-game rules, using a fresh flood fill of the board."""

from collections import Counter
from dataclasses import dataclass
from fractions import Fraction
from hashlib import sha256
import json
from pathlib import Path


DATA = Path(__file__).resolve().parents[1] / "data"
DIRECTIONS = ((0, 1), (1, 0), (0, -1), (-1, 0))
KINDS = {"c": "city", "r": "road", "f": "field", "m": "monastery"}
type Point = tuple[int, int]
type Node = tuple[int, int, str]


class RuleViolation(ValueError):
    def __init__(self, rule, message):
        super().__init__(message)
        self.rule = rule


def state_hash(state):
    encoded = json.dumps(state, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return sha256(encoded).hexdigest()


def win_credits(scores):
    highest = max(scores)
    share = Fraction(1, scores.count(highest))
    return [share if score == highest else Fraction(0) for score in scores]


@dataclass(frozen=True)
class Segment:
    # Side contacts use 0–3. Field contacts use 4–11, offset from the ports.
    contacts: tuple[int, ...]
    pennants: int = 0
    cities: tuple[int, ...] = ()


@dataclass(frozen=True)
class Tile:
    edges: str
    segments: dict[str, Segment]


def rotated_tile(entry, rotation):
    segments = {}
    for prefix, key in (("c", "cities"), ("r", "roads")):
        for index, part in enumerate(entry[key]):
            sides = tuple(("NESW".index(side) + rotation) % 4 for side in part["sides"])
            segments[f"{prefix}{index}"] = Segment(sides, part.get("pennants", 0))
    for index, part in enumerate(entry["fields"]):
        ports = tuple(4 + (port + 2 * rotation) % 8 for port in part["ports"])
        segments[f"f{index}"] = Segment(ports, cities=tuple(part["cities"]))
    if entry["monastery"]:
        segments["m"] = Segment(())
    edges = entry["edges"]
    return Tile(edges[-rotation:] + edges[:-rotation], segments)


class Rules:
    def __init__(self, ruleset="base-v1"):
        if ruleset != "base-v1":
            raise RuleViolation("S1", f"unsupported ruleset {ruleset!r}")
        self.settings = json.loads((DATA / "rulesets" / "base-v1.json").read_text(encoding="utf-8"))
        supported = {
            "format": "ruleset/1",
            "id": "base-v1",
            "tileSet": "base-v1",
            "unplaceableTile": "discard-and-redraw",
            "tiedFinalScore": "shared-win",
        }
        value_groups = {
            "players": {"min", "max"},
            "completed": {"roadPerTile", "cityPerTile", "cityPerPennant", "monastery"},
            "unfinished": {
                "roadPerTile", "cityPerTile", "cityPerPennant",
                "monasteryBase", "monasteryPerNeighbor",
            },
            "fields": {"enabled", "pointsPerCompletedCity"},
        }
        if (self.settings.keys() != supported.keys() | value_groups.keys() | {"meeplesPerPlayer"}
                or any(self.settings[key] != value for key, value in supported.items())
                or any(self.settings[key].keys() != keys for key, keys in value_groups.items())
                or self.settings["fields"]["enabled"] is not True
                or not 2 <= self.settings["players"]["min"] <= self.settings["players"]["max"] <= 5):
            raise RuleViolation("S1", "unsupported base-v1 ruleset options")
        catalog = json.loads((DATA / "tiles" / "base-v1.json").read_text(encoding="utf-8"))
        self.start_tile = catalog["startTile"]
        self.tiles = {
            entry["id"]: tuple(rotated_tile(entry, rotation) for rotation in range(4))
            for entry in catalog["tiles"]
        }
        self.deck_counts = Counter({entry["id"]: entry["count"] for entry in catalog["tiles"]})
        self.deck_counts[self.start_tile] -= 1

    def points(self, feature):
        kind = feature.kind
        values = self.settings["completed" if feature.complete else "unfinished"]
        if kind == "road":
            return values["roadPerTile"] * feature.tiles
        if kind == "city":
            return values["cityPerTile"] * feature.tiles + values["cityPerPennant"] * feature.pennants
        if kind == "monastery":
            if feature.complete:
                return values["monastery"]
            return values["monasteryBase"] + values["monasteryPerNeighbor"] * (feature.tiles - 1)
        return self.settings["fields"]["pointsPerCompletedCity"] * feature.completed_cities


@dataclass
class Feature:
    kind: str
    nodes: tuple[Node, ...]
    tiles: int
    complete: bool
    pennants: int
    completed_cities: int = 0


def neighbor(x, y, side):
    dx, dy = DIRECTIONS[side]
    return x + dx, y + dy


def facing_contact(x, y, contact):
    if contact < 4:
        return (*neighbor(x, y, contact), (contact + 2) % 4)
    side, half = divmod(contact - 4, 2)
    return (*neighbor(x, y, side), 4 + 2 * ((side + 2) % 4) + (1 - half))


class Position:
    """Board and scoring state. The record reader keeps track of draws."""

    def __init__(self, players, rules=None):
        self.rules = rules if rules is not None else Rules()
        settings = self.rules.settings
        if type(players) is not int or not settings["players"]["min"] <= players <= settings["players"]["max"]:
            raise RuleViolation("S2", "unsupported player count")
        self.board: dict[Point, tuple[str, int]] = {(0, 0): (self.rules.start_tile, 0)}
        self.meeples: dict[Node, int] = {}
        self.supply = [settings["meeplesPerPlayer"]] * players
        self.scores = [0] * players
        self.turn = 0
        self.final = False

    @property
    def player(self):
        return self.turn % len(self.scores)

    def tile_at(self, point):
        tile, rotation = self.board[point]
        return self.rules.tiles[tile][rotation]

    def touching_edges(self, x, y):
        edges = {}
        for side in range(4):
            point = neighbor(x, y, side)
            if point in self.board:
                edges[side] = self.tile_at(point).edges[(side + 2) % 4]
        return edges

    def legal_placements(self, tile):
        rotations = self.rules.tiles[tile]
        candidates = {neighbor(x, y, side) for x, y in self.board for side in range(4)}
        for x, y in sorted(candidates.difference(self.board)):
            touching = self.touching_edges(x, y)
            for rotation, variant in enumerate(rotations):
                if all(variant.edges[side] == edge for side, edge in touching.items()):
                    yield x, y, rotation

    def features(self):
        segments = {}
        contacts = {}
        for x, y in self.board:
            for name, segment in self.tile_at((x, y)).segments.items():
                node = x, y, name
                segments[node] = segment
                for contact in segment.contacts:
                    contacts[x, y, contact] = node

        features = []
        membership = {}
        visited = set()
        for seed in sorted(segments):
            if seed in visited:
                continue
            kind = KINDS[seed[2][0]]
            queue = [seed]
            visited.add(seed)
            complete = kind != "field"
            pennants = 0
            for x, y, name in queue:
                segment = segments[x, y, name]
                pennants += segment.pennants
                for contact in segment.contacts:
                    other = contacts.get(facing_contact(x, y, contact))
                    if other is None:
                        complete = False
                    elif other not in visited:
                        visited.add(other)
                        queue.append(other)
            tiles = len({(x, y) for x, y, _ in queue})
            if kind == "monastery":
                x, y, _ = seed
                tiles = sum((x + dx, y + dy) in self.board for dx in (-1, 0, 1) for dy in (-1, 0, 1))
                complete = tiles == 9
            feature = Feature(kind, tuple(sorted(queue)), tiles, complete, pennants)
            features.append(feature)
            for node in queue:
                membership[node] = feature

        for feature in features:
            if feature.kind == "field":
                bordering = set()
                for x, y, name in feature.nodes:
                    for city in segments[x, y, name].cities:
                        city_feature = membership[x, y, f"c{city}"]
                        if city_feature.complete:
                            bordering.add(city_feature.nodes[0])
                feature.completed_cities = len(bordering)
        return features

    def _validate_placement(self, tile, x, y, rotation):
        if tile not in self.rules.tiles:
            raise RuleViolation("S1", f"unknown tile {tile!r}")
        if type(rotation) is not int or not 0 <= rotation < 4:
            raise RuleViolation("T4", f"invalid rotation {rotation!r}")
        if type(x) is not int or type(y) is not int or (x, y) in self.board:
            raise RuleViolation("T2", f"tile requires an empty integer position, got ({x}, {y})")
        touching = self.touching_edges(x, y)
        if not touching:
            raise RuleViolation("T2", f"tile at ({x}, {y}) has no side neighbor")
        edges = self.rules.tiles[tile][rotation].edges
        if any(edges[side] != edge for side, edge in touching.items()):
            raise RuleViolation("T3", f"tile at ({x}, {y}) has a mismatched edge")

    def _claim(self, x, y, name, features):
        if self.supply[self.player] == 0:
            raise RuleViolation("M1", "player has no meeples available")
        node = x, y, name
        if name not in self.tile_at((x, y)).segments:
            raise RuleViolation("M2", f"segment {name!r} does not exist on this tile")
        feature = next(feature for feature in features if node in feature.nodes)
        if any(member in self.meeples for member in feature.nodes):
            raise RuleViolation("M3", f"segment {name!r} connects to an occupied feature")
        self.meeples[node] = self.player
        self.supply[self.player] -= 1

    def _counts(self, feature):
        counts = [0] * len(self.scores)
        for node in feature.nodes:
            if node in self.meeples:
                counts[self.meeples[node]] += 1
        return counts

    def _score(self, feature):
        counts = self._counts(feature)
        majority = max(counts)
        if majority == 0:
            return
        points = self.rules.points(feature)
        for player, count in enumerate(counts):
            if count == majority:
                self.scores[player] += points
            self.supply[player] += count
        for node in feature.nodes:
            self.meeples.pop(node, None)

    def play(self, tile, x, y, rotation, meeple=None):
        """Apply one placement and return its rebuilt features for serialization."""
        if self.final:
            raise RuleViolation("E1", "cannot play after final scoring")
        self._validate_placement(tile, x, y, rotation)
        self.board[x, y] = tile, rotation
        features = self.features()
        if meeple is not None:
            try:
                self._claim(x, y, meeple, features)
            except RuleViolation:
                del self.board[x, y]
                raise
        for feature in features:
            # A previous turn already returned every claim on previously closed features.
            if feature.complete:
                self._score(feature)
        self.turn += 1
        return features

    def finish(self):
        features = self.features()
        if not self.final:
            for feature in features:
                self._score(feature)
            self.final = True
        return features

    def state(self, deck_left, features=None):
        if features is None:
            features = self.features()
        return {
            "format": "turn-state/1",
            "turn": self.turn,
            "final": self.final,
            "deckLeft": deck_left,
            "scores": self.scores.copy(),
            "supply": self.supply.copy(),
            "tiles": [
                {"x": x, "y": y, "tile": tile, "rotation": rotation}
                for (x, y), (tile, rotation) in sorted(self.board.items())
            ],
            "meeples": [
                {"x": x, "y": y, "segment": name, "player": player}
                for (x, y, name), player in sorted(self.meeples.items())
            ],
            "features": [
                {
                    "kind": feature.kind,
                    "x": feature.nodes[0][0],
                    "y": feature.nodes[0][1],
                    "segment": feature.nodes[0][2],
                    "tiles": feature.tiles,
                    "pennants": feature.pennants,
                    "complete": feature.complete,
                    "completedCities": feature.completed_cities,
                    "meeples": self._counts(feature),
                }
                for feature in features
            ],
        }
