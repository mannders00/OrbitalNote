// Generate checked-in Android layers from the canonical app artwork.
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const mark = await readFile('app/ui/mark.svg', 'utf8');
  // The launcher supplies the outer mask; the desktop tile edge is not artwork.
  const art = mark.match(/<g id="foreground">([\s\S]*?)<\/g><!-- foreground-end -->/)[1];
  const background = mark.match(/<g id="background">([\s\S]*?)<\/g><!-- background-end -->/)[1].replace(/ rx="[^"]*"/g, '');
  const inset = scale => `<g transform="translate(${128 * (1 - scale)} ${128 * (1 - scale)}) scale(${scale})">${art}</g>`;
  const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">${body}</svg>`;
  const root = 'app/build/android/res';
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  async function render(path, size, body) {
    await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
    await page.setViewportSize({ width: size, height: size });
    const data = Buffer.from(svg(body)).toString('base64');
    await page.setContent(`<style>html,body{margin:0;background:transparent}img{display:block;width:100vw;height:100vh}</style><img src="data:image/svg+xml;base64,${data}">`);
    await page.locator('img').evaluate(img => img.decode());
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path, omitBackground: true });
  }
  await render(`${root}/drawable-nodpi/ic_launcher_background.png`, 432, background);
  // Android crops the centered 108dp layer to a 72dp launcher viewport.
  // Leave room for the page corners and orbit inside a circular mask.
  await render(`${root}/drawable-nodpi/ic_launcher_foreground.png`, 432, inset(.60));
  for (const [density, size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]) {
    await render(`${root}/mipmap-${density}/ic_launcher.png`, size, background + inset(.80));
  }
  console.log('Rendered Android adaptive layers and five opaque legacy launcher sizes.');
} finally { await browser.close(); }
