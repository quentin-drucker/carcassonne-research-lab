// Draws every tile type from the catalog. Field regions are colored by the catalog's own numbering.
import { writeFileSync } from "node:fs";
import { SIZE, cityPath, isJunction, rasterize, fieldsFromDrawing, roadPath } from "./tile-geometry.ts";
import { START_TILE, TILES, type TileType } from "../src/engine/tiles.ts";

const FIELD_COLORS = ["#A8B68B", "#D9C27A", "#8FB3B0", "#C9A3B4"];
const CITY_COLORS = ["#B5806B", "#D9A27E"];
const STEP = 2;

function drawTile(tile: TileType): string {
  const cells = rasterize(tile);
  const drawn = fieldsFromDrawing(tile, cells);
  const catalogIndex = (region: number) => tile.fields.findIndex((f) => f.ports.join() === drawn[region]?.ports.join());
  const parts: string[] = [];
  const color = (i: number) => {
    const cell = cells[i]!;
    if (cell.kind === "building") return FIELD_COLORS[0]!;
    return cell.kind === "field" ? (FIELD_COLORS[catalogIndex(cell.index)] ?? "#FF00FF") : "";
  };
  for (let y = 0; y < SIZE; y += STEP)
    for (let x = 0, start = 0; x < SIZE; x += STEP) {
      const c = color(y * SIZE + x);
      if (x + STEP < SIZE && color(y * SIZE + x + STEP) === c) continue;
      if (c) parts.push(`<path shape-rendering="crispEdges" fill="${c}" d="M${start} ${y}h${x + STEP - start}v${STEP}h-${x + STEP - start}z"/>`);
      start = x + STEP;
    }
  // Slightly wider than the measured road, to cover the stepped edges of the field cells.
  for (const road of tile.roads) parts.push(`<path d="${roadPath(road.sides)}" fill="none" stroke="#F7F2E6" stroke-width="10"/>`);
  tile.cities.forEach((city, i) =>
    parts.push(`<path d="${cityPath(city.sides)}" fill="${CITY_COLORS[i]}" fill-rule="evenodd" stroke="#5E3A2C" stroke-width="2.5"/>`),
  );
  if (isJunction(tile)) parts.push(`<circle cx="50" cy="50" r="10" fill="#6B5642"/>`);
  if (tile.monastery) parts.push(`<path d="M35 65V45L50 33 65 45V65Z" fill="#292F2B"/><path d="M50 40v14M45 45h10" stroke="#F7F2E6" stroke-width="3"/>`);
  const pennantAt = tile.cities[0]?.sides.length === 2 && tile.edges[0] === "f" ? "43 39" : "14 10";
  if (tile.cities[0]?.pennants) parts.push(`<path d="M${pennantAt}h14v10q0 6-7 9q-7-3-7-9z" fill="#2F5D8C" stroke="#fff" stroke-width="1.5"/>`);
  return `<g clip-path="url(#tile)">${parts.join("")}</g><rect width="100" height="100" fill="none" stroke="#292F2B"/>`;
}

const COLUMNS = 6;
const tiles = TILES.map((tile, i) => {
  const x = 24 + (i % COLUMNS) * 172;
  const y = 84 + Math.floor(i / COLUMNS) * 196;
  const start = tile.id === START_TILE ? " (one is the start)" : "";
  return `<g transform="translate(${x} ${y})"><g transform="scale(1.4)">${drawTile(tile)}</g>
<text y="158" class="id">${tile.id}</text><text y="174">×${tile.count}${start}</text></g>`;
});
const total = TILES.reduce((sum, t) => sum + t.count, 0);
writeFileSync(
  "docs/tile-sheet.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1050 880" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#292F2B">
<style>.id{font-weight:600;font-size:11px}</style><clipPath id="tile"><rect width="100" height="100"/></clipPath><rect width="1050" height="880" fill="#F2EBDD"/>
<text x="24" y="36" font-size="20" font-weight="600">Tile catalog base-v1: ${TILES.length} types, ${total} tiles</text>
<text x="24" y="58">Separate fields on a tile have different colors, and so do separate cities (brown, tan). White is road, a blue shield is a pennant, and a dark dot ends every road it touches.</text>
${tiles.join("\n")}
</svg>
`,
);
console.log(`docs/tile-sheet.svg: ${TILES.length} types, ${total} tiles`);
