// What is filmed: scenes of the stage by name, and pages of the site with a script of clicks.
import { liveGame } from "./live-game.ts";
export interface Step { at: number; click?: string | ((page: any) => Promise<{ x: number; y: number }>); key?: string; started?: boolean; done?: boolean }
export interface Shot { length: number; stage?: string; begin?: number; url?: string; pointer?: { x: number; y: number }; script?: Step[]; prepare?: (page: any, photo: string) => Promise<void>; each?: string; style?: string; settle?: number[] }

/** Where the free place is on screen in the view from above, by the same rule as Rig.fit. */
async function freePlace(page: any): Promise<{ x: number; y: number }> {
  const { cell, bounds: { xs, ys } } = liveGame(), view = await page.locator("#view").boundingBox(), [l, r] = xs as [number, number], [b, t] = ys as [number, number];
  const perTile = view.height / ((Math.max(t - b + 1, ((r - l + 1) * view.height) / view.width, 4.5)) * 1.08);
  return { x: view.x + view.width / 2 + (cell.x - (l + r) / 2) * perTile, y: view.y + view.height / 2 - (cell.y - (b + t) / 2) * perTile };
}
const readPhoto = async (page: any, photo: string) => {
  for (const c of ["yellow", "green", "black"]) await page.click(`[data-key="${c}"]`);
  await page.setInputFiles("#photo", photo); await page.waitForSelector("text=/Read \\d+ tiles/", { timeout: 60000 }); await page.waitForTimeout(9000);
};
/** The tools would cover the lowest tiles, and the photo was taken in dim light. */
const STYLE = ".tools { display: none !important } [data-picture='photo-crop'] canvas { filter: brightness(1.9) }";
export const SHOTS: Record<string, Shot> = {
  flight: { length: 4.2, stage: "flight" }, growth: { length: 4.8, stage: "growth" }, photo: { length: 6.6, stage: "photo" }, finale: { length: 4.8, stage: "finale" }, results: { length: 3.8, stage: "results" },
  replay: { length: 4.1, url: "/src/viewer/index.html?game=experts-4&turn=44&select=0.c0", pointer: { x: 420, y: 560 }, prepare: async (page) => { await page.selectOption("#speed", "2"); }, script: [{ at: 0.6, click: "#play" }, { at: 2.4, click: "#above" }] },
  play: { length: 5, url: "/src/viewer/index.html?play", pointer: { x: 700, y: 600 }, style: ".tools { display: none !important } :focus-visible { outline: none !important } #view { outline: none !important }", script: [{ at: 0.6, click: freePlace }, { at: 1.25, key: "r" }, { at: 1.8, key: "r" }, { at: 2.6, click: '[data-spot]:has-text("City")' }, { at: 3.3, click: '[data-key="place"]' }], settle: [3.4] },
  // The reader takes this tile for one with two cities. The photo shows one.
  check: { length: 5, url: "/src/viewer/follow.html", pointer: { x: 1000, y: 640 }, prepare: readPhoto, style: STYLE, script: [{ at: 0.6, click: '[data-key="check"]' }, { at: 2.3, click: '[data-key="change"]' }, { at: 3.2, click: '[data-key="tile-city-cap"]' }] },
  forecast: { length: 2.8, url: "/src/viewer/follow.html", pointer: { x: 1100, y: 800 }, style: STYLE, prepare: async (page, photo) => {
    await readPhoto(page, photo); for (const k of ["check", "change", "tile-city-cap", "done"]) await page.click(`[data-key="${k}"]`);
    await page.waitForTimeout(9000); await page.evaluate("document.querySelector('#standings').scrollIntoView()");
  }, each: "const k=Math.min(1,Math.max(0,(t-.3)/1.1)),e=1-(1-k)**3;for(const i of document.querySelectorAll('.chance i')){i.dataset.win??=i.style.getPropertyValue('--win');i.style.setProperty('--win',parseFloat(i.dataset.win)*e+'%')}" },
};
