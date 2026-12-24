// The chart of win shares at tables of different sizes.
interface Estimate { share: number; low: number; high: number }
export interface TableSize { players: number; decks: number; games: number; shares: Record<string, Estimate> }

const percent = (v: number, digits = 0) => `${(100 * v).toFixed(digits)}%`;
const title = (name: string) => name[0]!.toUpperCase() + name.slice(1);

/** One panel per table size and one row per player, in the same order everywhere. The dashed line is an equal share. */
export function sizeChart(sizes: readonly TableSize[]): string {
  const names = Object.keys(sizes[0]!.shares).sort((a, b) => sizes[0]!.shares[b]!.share - sizes[0]!.shares[a]!.share);
  const top = Math.max(0.6, Math.ceil(5 * Math.max(...sizes.flatMap((s) => Object.values(s.shares).map((v) => v.high)))) / 5), step = 36, left = 78, across = 180, x = (v: number) => left + (across * v) / top;
  const bottom = 12 + names.length * step, ticks = Array.from({ length: Math.round(top / 0.2) + 1 }, (_, i) => i * 0.2);
  return `<div class="panels">${sizes.map(({ players, shares }) => `<figure><figcaption>${players} players</figcaption><svg viewBox="0 0 ${left + across + 44} ${bottom + 24}" width="${left + across + 44}" height="${bottom + 24}" role="img" aria-label="Win share with ${players} players: ${names.map((n) => `${n} ${percent(shares[n]!.share)}`).join(", ")}">
${ticks.map((v) => `<line class="grid" x1="${x(v)}" x2="${x(v)}" y1="8" y2="${bottom}"/><text x="${x(v)}" y="${bottom + 18}" text-anchor="middle">${percent(v)}</text>`).join("")}<line class="equal" x1="${x(1 / players)}" x2="${x(1 / players)}" y1="8" y2="${bottom}"/>
${names.map((n, i) => { const { share, low, high } = shares[n]!, y = 12 + step * (i + 0.5); return `<g><title>${title(n)}: ${percent(share, 1)}, 95% interval ${percent(low, 1)} to ${percent(high, 1)}</title><rect x="0" y="${y - step / 2}" width="${left + across + 44}" height="${step}" fill="transparent"/><text class="value" x="0" y="${y + 5}">${title(n)}</text><line class="spread" x1="${x(low)}" x2="${x(high)}" y1="${y}" y2="${y}"/><circle class="more" cx="${x(share)}" cy="${y}" r="6"/><text class="value" x="${x(high) + 11}" y="${y + 5}">${percent(share)}</text></g>`; }).join("")}</svg></figure>`).join("")}</div>`;
}
