// node assets/trailer/try.ts SHOT t t t   draws single moments of the stage to artifacts/trailer/try-SHOT-T.jpg
import { stagePage } from "./browser.ts";
const [shot, ...times] = process.argv.slice(2), { page, browser, grab } = await stagePage(shot!);
for (const t of times) { await page.evaluate((s: number) => (window as any).seek(s), Number(t)); await grab(`artifacts/trailer/try-${shot}-${t}.jpg`); }
await browser.close();
