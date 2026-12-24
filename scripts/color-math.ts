// Color measurements for the design checks: contrast, and how far apart two colors look with and without color blindness.
type Triple = [number, number, number];

const linear = (hex: string) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as Triple;
const apply = (m: number[][], v: Triple) => m.map((row) => row[0]! * v[0] + row[1]! * v[1] + row[2]! * v[2]) as Triple;

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [low, high] = [a, b].map((c) => { const [r, g, b] = linear(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }).sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

// Machado, Oliveira and Fernandes (2009), full severity, applied to linear RGB.
export const VISION = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
export type Vision = keyof typeof VISION;

function oklab(rgb: Triple): Triple {
  const lms = apply([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], rgb);
  return apply([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.4072456426, -0.4331496797]], lms.map((v) => Math.cbrt(Math.max(0, v))) as Triple);
}

/** Distance in OKLab times 100. About 2 is just noticeable side by side. */
export function difference(a: string, b: string, vision: Vision = "normal"): number {
  const [p, q] = [a, b].map((c) => oklab(apply(VISION[vision], linear(c))));
  return 100 * Math.hypot(p![0] - q![0], p![1] - q![1], p![2] - q![2]);
}

/** The smallest difference over normal vision and all three kinds of color blindness. */
export const worstDifference = (a: string, b: string): number => Math.min(...(Object.keys(VISION) as Vision[]).map((v) => difference(a, b, v)));

/** The color as someone with this vision would see it. */
export function simulate(hex: string, vision: Vision): string {
  const encode = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
  return "#" + apply(VISION[vision], linear(hex)).map((v) => encode(v).toString(16).padStart(2, "0")).join("");
}
