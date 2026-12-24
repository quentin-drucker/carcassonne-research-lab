// Pictures as numbers: a photo at several sizes, and small color samples of any four-cornered piece of it.
export interface Photo { width: number; height: number; /** Red, green, blue and alpha, 0 to 255, like a canvas gives them. */ data: ArrayLike<number> }
export interface Point { x: number; y: number }
/** Corners from the top left, clockwise. */
export type Quad = [Point, Point, Point, Point];

interface Level { width: number; height: number; rgb: Float32Array }

/** The photo at full, half, quarter size and so on, so that a sample of any size averages the right area. */
export class Pyramid {
  readonly levels: Level[];
  constructor({ width, height, data }: Photo) {
    const rgb = new Float32Array(width * height * 3);
    for (let i = 0, n = width * height; i < n; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = data[i * 4 + c]! / 255;
    this.levels = [{ width, height, rgb }];
    for (let last = this.levels[0]!; Math.min(last.width, last.height) > 16; ) this.levels.push((last = half(last)));
  }

  /** The same photo with other colors: each new channel is a mix of the old three. */
  recolored(mix: readonly (readonly number[])[]): Pyramid {
    const copy = Object.create(Pyramid.prototype) as { levels: Level[] };
    copy.levels = this.levels.map(({ width, height, rgb }) => {
      const out = new Float32Array(rgb.length);
      for (let i = 0; i < rgb.length; i += 3) for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, mix[c]![0]! * rgb[i]! + mix[c]![1]! * rgb[i + 1]! + mix[c]![2]! * rgb[i + 2]!);
      return { width, height, rgb: out };
    });
    return copy as Pyramid;
  }

  /** `size` x `size` colors from inside the four corners, row by row. Outside the photo it repeats the border. */
  sample(quad: Quad, size: number, out = new Float32Array(size * size * 3)): Float32Array {
    const h = homography(quad), side = (distance(quad[0], quad[1]) + distance(quad[1], quad[2]) + distance(quad[2], quad[3]) + distance(quad[3], quad[0])) / 4;
    const depth = Math.max(0, Math.min(this.levels.length - 1, Math.round(Math.log2(side / size)))), { width, height, rgb } = this.levels[depth]!, scale = 2 ** depth;
    for (let row = 0, o = 0; row < size; row++) for (let column = 0; column < size; column++, o += 3) {
      const { x, y } = through(h, (column + 0.5) / size, (row + 0.5) / size);
      const px = Math.max(0, Math.min(width - 1.001, x / scale - 0.5)), py = Math.max(0, Math.min(height - 1.001, y / scale - 0.5));
      const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0, i = (y0 * width + x0) * 3, j = i + width * 3;
      for (let c = 0; c < 3; c++) out[o + c] = (rgb[i + c]! * (1 - fx) + rgb[i + 3 + c]! * fx) * (1 - fy) + (rgb[j + c]! * (1 - fx) + rgb[j + 3 + c]! * fx) * fy;
    }
    return out;
  }
}

function half({ width, height, rgb }: Level): Level {
  const w = width >> 1, h = height >> 1, out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const i = (2 * y * width + 2 * x) * 3 + c;
    out[(y * w + x) * 3 + c] = (rgb[i]! + rgb[i + 3]! + rgb[i + width * 3]! + rgb[i + width * 3 + 3]!) / 4;
  }
  return { width: w, height: h, rgb: out };
}

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** A projective map as eight numbers: x = (ax + by + c) / (gx + hy + 1), y = (dx + ey + f) / (the same). */
export type Homography = ArrayLike<number>;

export function through(h: Homography, u: number, v: number): Point {
  const w = h[6]! * u + h[7]! * v + 1;
  return { x: (h[0]! * u + h[1]! * v + h[2]!) / w, y: (h[3]! * u + h[4]! * v + h[5]!) / w };
}

const UNIT: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const homography = (quad: Quad): Homography => fit(UNIT, quad);

/** Solves equations given as rows with the right side last. */
export function solve(a: Float64Array[]): number[] {
  const n = a.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(a[k]![i]!) > Math.abs(a[best]![i]!)) best = k;
    [a[i], a[best]] = [a[best]!, a[i]!];
    const pivot = a[i]![i]!;
    if (Math.abs(pivot) < 1e-12) throw new Error("these points do not span an area");
    for (let k = 0; k < n; k++) if (k !== i) { const f = a[k]![i]! / pivot; for (let j = i; j <= n; j++) a[k]![j]! -= f * a[i]![j]!; }
  }
  return a.map((row, i) => row[n]! / row[i]!);
}

/** The map that takes `from` to `to` with the smallest squared error. Needs four points or more. */
export function fit(from: readonly Point[], to: readonly Point[]): Homography {
  const a = Array.from({ length: 8 }, () => new Float64Array(9));
  const add = (row: number[], value: number) => { for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) a[i]![j]! += row[i]! * row[j]!; a[i]![8]! += row[i]! * value; } };
  from.forEach(({ x: u, y: v }, k) => {
    const { x, y } = to[k]!;
    add([u, v, 1, 0, 0, 0, -u * x, -v * x], x);
    add([0, 0, 0, u, v, 1, -u * y, -v * y], y);
  });
  return solve(a);
}
