// Films one shot frame by frame:   node assets/trailer/film.ts SHOT [every]
// The page's clock only moves when a frame is taken, so motion is perfectly even however long a frame needs.
import { mkdirSync, rmSync } from "node:fs";
import { PHOTO, open, stagePage } from "./browser.ts";
import { SHOTS } from "./shots.ts";
import { liveGame } from "./live-game.ts";

const FPS = 60, [name, every = "1", from = "0", to = "1"] = process.argv.slice(2), shot = SHOTS[name!]!, out = `artifacts/trailer/${name}`, step = Number(every);
const frames = Math.round(shot.length * FPS);
if (from === "0") rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const file = (i: number) => `${out}/${String(i).padStart(4, "0")}.jpg`;

if (shot.stage) {
  const { page, browser, grab } = await stagePage(shot.stage);
  for (let i = Math.round(frames * Number(from)); i < Math.round(frames * Number(to)); i += step) { await page.evaluate((t: number) => (window as any).seek(t), i / FPS + (shot.begin ?? 0)); await grab(file(i)); }
  await browser.close();
} else {
  const { page, browser, grab } = await open(shot.url!, { width: 1280, height: 720, scale: 2 }, async (page) => {
    await page.addInitScript(() => {
      const w = window as any, real = { now: performance.now.bind(performance), frame: w.requestAnimationFrame.bind(w), wait: w.setTimeout.bind(w) };
      let held = false, now = 0, queue: ((t: number) => void)[] = [], waiting: { at: number; act: () => void }[] = [];
      performance.now = () => (held ? now : real.now());
      w.requestAnimationFrame = (act: (t: number) => void) => (held ? queue.push(act) : real.frame(act));
      w.setTimeout = (act: () => void, ms = 0, ...more: unknown[]) => (held ? waiting.push({ at: now + ms, act }) : real.wait(act, ms, ...more));
      w.hold = () => { now = real.now(); held = true; };
      w.advance = (ms: number) => {
        now += ms;
        for (const a of document.getAnimations()) { a.pause(); a.currentTime = Number(a.currentTime) + ms; }
        const due = waiting.filter((x) => x.at <= now); waiting = waiting.filter((x) => x.at > now); due.forEach((x) => x.act());
        const list = queue; queue = []; list.forEach((act) => act(now));
      };
      for (const kind of ["play", "replay"]) localStorage.setItem(`carcassonne-tip-${kind}`, "seen");
    });
    if (name === "play") { const { saved } = liveGame(); await page.addInitScript((s: string) => localStorage.setItem("carcassonne-live-game", s), JSON.stringify(saved)); }
  });
  await page.waitForFunction("!document.querySelector('#wait')", undefined, { timeout: 60000 });
  await page.addStyleTag({ content: `${shot.style ?? ""} #pointer { position: fixed; left: 0; top: 0; z-index: 99; width: 26px; height: 26px; pointer-events: none; filter: drop-shadow(0 2px 3px #0009) } #ring { position: fixed; z-index: 98; border: 3px solid #f2ebdd; border-radius: 50%; pointer-events: none; opacity: 0 } #photo { display: none }` });
  await page.evaluate(() => { document.body.insertAdjacentHTML("beforeend", '<div id="ring"></div><svg id="pointer" viewBox="0 0 24 24"><path d="M3 2l7.5 18 2.6-7.4L20.5 10z" fill="#fff" stroke="#1c1b1a" stroke-width="1.6" stroke-linejoin="round"/></svg>'); });
  await shot.prepare?.(page, PHOTO);
  await page.waitForTimeout(1500);
  await page.evaluate("hold()");
  let pointer = shot.pointer ?? { x: 640, y: 760 }, route: { from: typeof pointer; to: typeof pointer; start: number; end: number } | null = null, clicked = -9;
  const todo = [...(shot.script ?? [])];
  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    for (const s of todo.filter((s) => !s.started && t >= s.at - 0.42)) { // The pointer needs 0.4 s to get there.
      s.started = true;
      if (s.click) { const box = typeof s.click === "string" ? await page.locator(s.click).first().boundingBox() : { ...(await s.click(page)), width: 0, height: 0 }; if (!box) throw new Error(`${s.click} is not on the page at ${t}`); route = { from: pointer, to: { x: box.x + box.width / 2, y: box.y + box.height / 2 }, start: t, end: s.at }; }
    }
    if (route) { const k = Math.min(1, (t - route.start) / Math.max(0.01, route.end - route.start)), e = k * k * (3 - 2 * k); pointer = { x: route.from.x + (route.to.x - route.from.x) * e, y: route.from.y + (route.to.y - route.from.y) * e - Math.sin(Math.PI * k) * 14 }; }
    for (const s of todo.filter((s) => !s.done && t >= s.at)) { s.done = true; if (s.click) { await page.mouse.click(route!.to.x, route!.to.y); pointer = route!.to; route = null; clicked = t; } if (s.key) await page.keyboard.press(s.key); }
    const ripple = (t - clicked) / 0.45;
    await page.evaluate(([x, y, r, tt, extra]: any) => {
      const p = document.querySelector<HTMLElement>("#pointer")!, ring = document.querySelector<HTMLElement>("#ring")!; p.style.transform = `translate(${x - 3}px,${y - 2}px)`;
      const size = 14 + 46 * r; Object.assign(ring.style, { opacity: String(r < 1 ? 1 - r : 0), width: `${size}px`, height: `${size}px`, left: `${x - size / 2}px`, top: `${y - size / 2}px` });
      if (extra) new Function("t", extra)(tt);
      (window as any).advance(1000 / 60);
    }, [pointer.x, pointer.y, Math.min(1, ripple), t, shot.each ?? ""]);
    if (shot.settle?.some((s) => Math.abs(s - t) < 0.5 / FPS)) await page.waitForTimeout(2500); // A worker needs real time.
    if (i % step === 0) await grab(file(i));
  }
  await browser.close();
}
console.log(name, frames, "frames");
