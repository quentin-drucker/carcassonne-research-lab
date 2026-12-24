// Opens a page in headless Edge for filming. Uses the browser library that comes with the globally installed playwright-cli.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const root = execSync("npm root -g").toString().trim(), { chromium } = createRequire(join(root, "@playwright/cli/package.json"))("playwright-core");
export const SERVER = "http://localhost:5173", PHOTO = "references/private/boards/03_Originals/Later/IMG_8569.jpeg";

export async function open(url: string, view: { width: number; height: number; scale: number }, prepare: (page: any) => Promise<void> = async () => {}) {
  const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--enable-unsafe-webgpu", "--force_high_performance_gpu", "--hide-scrollbars"] });
  const page = await browser.newPage({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: view.scale });
  page.on("pageerror", (e: Error) => console.log("page error:", e.message)); page.on("console", (m: any) => { if (["error", "log"].includes(m.type())) console.log(`page: ${m.text()}`); });
  await prepare(page); await page.goto(`${SERVER}${url}`);
  const client = await page.context().newCDPSession(page);
  /** Saves what the page shows now. */
  const grab = async (file: string) => { const { data } = await client.send("Page.captureScreenshot", { format: "jpeg", quality: 96, optimizeForSpeed: true, ...(view.scale > 1 && { clip: { x: 0, y: 0, width: view.width, height: view.height, scale: view.scale } }) }); writeFileSync(file, Buffer.from(data, "base64")); };
  return { browser, page, grab };
}

export async function stagePage(shot: string) {
  const opened = await open(`/assets/trailer/stage.html?shot=${shot}`, { width: 1920, height: 1080, scale: 1 }, (page) => page.route("**/trailer/photo.jpeg", (r: any) => r.fulfill({ path: PHOTO })));
  await opened.page.waitForFunction("window.seek", undefined, { timeout: 60000 });
  return opened;
}
