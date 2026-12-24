import { Board, cellOf } from "./board.ts";
import { SIDES, TILES, segments } from "./tiles.ts";

// A segment is one city, road, field or monastery on one tile. Its number is (turn placed) * 8 + position in segments().
const PER_TILE = 8;
const MAX_SEGMENTS = 73 * PER_TILE;
const NONE = -1;

export type Kind = "city" | "road" | "field" | "monastery";
const KINDS: Record<string, Kind> = { c: "city", r: "road", f: "field", m: "monastery" };

interface TileLayout {
  names: string[];
  kinds: Kind[];
  /** Sides through which each segment can still grow. Always 0 for fields and monasteries. */
  openSides: number[];
  pennants: number[];
  /** For each field segment, the city segments it borders. Empty for the rest. */
  bordering: number[][];
}

const LAYOUT: TileLayout[] = TILES.map((tile) => {
  const names = segments(tile);
  const kinds = names.map((n) => KINDS[n[0]!]!);
  const entry = (i: number) => Number(names[i]![1]);
  return {
    names,
    kinds,
    openSides: kinds.map((k, i) => (k === "city" ? tile.cities[entry(i)]!.sides.length : k === "road" ? tile.roads[entry(i)]!.sides.length : 0)),
    pennants: kinds.map((k, i) => (k === "city" ? tile.cities[entry(i)]!.pennants : 0)),
    bordering: kinds.map((k, i) => (k === "field" ? tile.fields[entry(i)]!.cities : [])),
  };
});

/** AT_SIDE[(type * 4 + rotation) * 4 + side]: the city or road segment there, or NONE on a field side. */
const AT_SIDE = new Int8Array(TILES.length * 16).fill(NONE);
/** AT_PORT[(type * 4 + rotation) * 8 + port]: the field segment there, or NONE on a city side. */
const AT_PORT = new Int8Array(TILES.length * 32).fill(NONE);
TILES.forEach((tile, type) => {
  for (let rotation = 0; rotation < 4; rotation++) {
    const turned = type * 4 + rotation;
    [...tile.cities, ...tile.roads].forEach(({ sides }, segment) => {
      for (const side of sides) AT_SIDE[turned * 4 + ((SIDES.indexOf(side) + rotation) & 3)] = segment;
    });
    tile.fields.forEach(({ ports }, i) => {
      for (const port of ports) AT_PORT[turned * 8 + ((port + 2 * rotation) & 7)] = tile.cities.length + tile.roads.length + i;
    });
  }
});

const NORTH = cellOf(0, 1) - cellOf(0, 0);
const NEIGHBOR = [NORTH, 1, -NORTH, -1] as const;
export const AROUND = [NORTH - 1, NORTH, NORTH + 1, -1, 1, -NORTH - 1, -NORTH, -NORTH + 1] as const;

/** The board plus its connected features (rules F1 to F5). Every placement can be undone exactly. */
export class Landscape {
  readonly board = new Board();
  /** Cell of each placed tile, in order. */
  readonly cells: number[] = [];
  private readonly turnAt = new Uint8Array(this.board.tile.length);

  // Union-find without path compression, so joins can be taken back in reverse order.
  private readonly parent = new Int16Array(MAX_SEGMENTS);
  private readonly weight = new Int16Array(MAX_SEGMENTS);
  private readonly openSides = new Int16Array(MAX_SEGMENTS);
  private readonly pennantCount = new Int16Array(MAX_SEGMENTS);
  /** Meeples on each feature: three bits per seat, enough for seven meeples each. Game sets them, joins add them up. */
  readonly claims = new Int16Array(MAX_SEGMENTS);
  /** Segments of a feature form a ring. Swapping two links joins two rings, and swapping them again separates them. */
  private readonly ring = new Int16Array(MAX_SEGMENTS);
  /** Joins as the absorbed feature, closed sides as -1 - feature. */
  private readonly log: number[] = [];
  private readonly logStart: number[] = [];
  /** Marks what the current count has visited. Doubles, because long runs would overflow a 32-bit pass number. */
  private readonly seen = new Float64Array(MAX_SEGMENTS);
  private pass = 0;

  /** Number of segment slots in use. Not every slot holds a segment. */
  get segmentLimit(): number {
    return this.cells.length * PER_TILE;
  }

  place(type: number, cell: number, rotation: number): void {
    this.board.place(type, cell, rotation);
    const turn = this.cells.length;
    const first = turn * PER_TILE;
    this.cells.push(cell);
    this.turnAt[cell] = turn;
    this.logStart.push(this.log.length);

    const layout = LAYOUT[type]!;
    for (let i = 0; i < layout.names.length; i++) {
      const s = first + i;
      this.parent[s] = this.ring[s] = s;
      this.weight[s] = 1;
      this.openSides[s] = layout.openSides[i]!;
      this.pennantCount[s] = layout.pennants[i]!;
    }

    const turned = type * 4 + rotation;
    for (let side = 0; side < 4; side++) {
      const next = cell + NEIGHBOR[side]!;
      const nextType = this.board.tile[next]!;
      if (nextType < 0) continue;
      const nextFirst = this.turnAt[next]! * PER_TILE;
      const nextTurned = nextType * 4 + this.board.rotation[next]!;
      const facing = side ^ 2;
      const mine = AT_SIDE[turned * 4 + side]!;
      if (mine !== NONE) {
        const feature = this.join(first + mine, nextFirst + AT_SIDE[nextTurned * 4 + facing]!);
        this.openSides[feature]! -= 2;
        this.log.push(-1 - feature);
      }
      // A half-side meets the half-side opposite it, which has the other parity.
      for (let half = 0; half < 2; half++) {
        const field = AT_PORT[turned * 8 + 2 * side + half]!;
        if (field !== NONE) this.join(first + field, nextFirst + AT_PORT[nextTurned * 8 + 2 * facing + 1 - half]!);
      }
    }
  }

  undo(): void {
    const start = this.logStart.pop()!;
    while (this.log.length > start) {
      const entry = this.log.pop()!;
      if (entry < 0) this.openSides[-1 - entry]! += 2;
      else {
        const into = this.parent[entry]!;
        this.parent[entry] = entry;
        this.weight[into]! -= this.weight[entry]!;
        this.openSides[into]! -= this.openSides[entry]!;
        this.pennantCount[into]! -= this.pennantCount[entry]!;
        this.claims[into]! -= this.claims[entry]!;
        this.swapRings(entry, into);
      }
    }
    this.cells.pop();
    this.board.undo();
  }

  private join(a: number, b: number): number {
    let into = this.feature(a);
    let from = this.feature(b);
    if (into === from) return into;
    if (this.weight[into]! < this.weight[from]!) [into, from] = [from, into];
    this.parent[from] = into;
    this.weight[into]! += this.weight[from]!;
    this.openSides[into]! += this.openSides[from]!;
    this.pennantCount[into]! += this.pennantCount[from]!;
    this.claims[into]! += this.claims[from]!;
    this.swapRings(from, into);
    this.log.push(from);
    return into;
  }

  private swapRings(a: number, b: number): void {
    const next = this.ring[a]!;
    this.ring[a] = this.ring[b]!;
    this.ring[b] = next;
  }

  /** The feature a segment belongs to, named by one of its segments. The name can change when tiles are added. */
  feature(segment: number): number {
    while (this.parent[segment] !== segment) segment = this.parent[segment]!;
    return segment;
  }

  /** Segments of the tile placed on the given turn. After an undo the same numbers name another tile's segments, so do not keep them. */
  segmentsOf(turn: number): number[] {
    return LAYOUT[this.typeOf(turn)]!.names.map((_, i) => turn * PER_TILE + i);
  }

  hasSegment(segment: number): boolean {
    return segment >= 0 && segment < this.segmentLimit && (segment & 7) < LAYOUT[this.typeOf(segment >> 3)]!.names.length;
  }

  /** The monastery on this cell, or -1. */
  monasteryAt(cell: number): number {
    const type = this.board.tile[cell]!;
    const i = type < 0 ? -1 : LAYOUT[type]!.kinds.indexOf("monastery");
    return i < 0 ? -1 : this.turnAt[cell]! * PER_TILE + i;
  }

  /** How many meeples a seat has on the feature. */
  meeples(segment: number, player: number): number {
    return (this.claims[this.feature(segment)]! >> (3 * player)) & 7;
  }

  /** All segments of the feature that contains this one. */
  members(segment: number): number[] {
    const found = [segment];
    for (let s = this.ring[segment]!; s !== segment; s = this.ring[s]!) found.push(s);
    return found;
  }

  kind(segment: number): Kind {
    return LAYOUT[this.typeOf(segment >> 3)]!.kinds[segment & 7]!;
  }

  /** Name within the tile, such as c0. */
  segmentName(segment: number): string {
    return LAYOUT[this.typeOf(segment >> 3)]!.names[segment & 7]!;
  }

  cell(segment: number): number {
    return this.cells[segment >> 3]!;
  }

  private typeOf(turn: number): number {
    return this.board.tile[this.cells[turn]!]!;
  }

  /** Rules F1 to F4. */
  isComplete(segment: number): boolean {
    const kind = this.kind(segment);
    if (kind === "field") return false;
    return kind === "monastery" ? this.tileCount(segment) === 9 : this.openSides[this.feature(segment)] === 0;
  }

  /** Sides through which a road or city can still grow. */
  openEnds(segment: number): number {
    return this.openSides[this.feature(segment)]!;
  }

  pennants(segment: number): number {
    return this.pennantCount[this.feature(segment)]!;
  }

  /** Different tiles in the feature (rule G7). For a monastery, itself plus the tiles around it. */
  tileCount(segment: number): number {
    if (this.kind(segment) === "monastery") {
      let count = 1;
      for (const step of AROUND) if (this.board.tile[this.cell(segment) + step]! >= 0) count++;
      return count;
    }
    this.pass++;
    let count = 0;
    let s = segment;
    do {
      const turn = s >> 3;
      if (this.seen[turn] !== this.pass) {
        this.seen[turn] = this.pass;
        count++;
      }
      s = this.ring[s]!;
    } while (s !== segment);
    return count;
  }

  /** Different completed cities that border a field (rule E5). */
  completedCities(field: number): number {
    this.pass++;
    let count = 0;
    let s = field;
    do {
      for (const city of LAYOUT[this.typeOf(s >> 3)]!.bordering[s & 7]!) {
        const feature = this.feature((s & ~7) + city);
        if (this.seen[feature] === this.pass) continue;
        this.seen[feature] = this.pass;
        if (this.openSides[feature] === 0) count++;
      }
      s = this.ring[s]!;
    } while (s !== field);
    return count;
  }
}
