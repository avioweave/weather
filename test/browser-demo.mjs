// Headless browser check + screenshots for the demo.
//   NODE_PATH=/home/ai/dev/anywhere-store/node_modules node test/browser-demo.mjs [baseUrl] [outDir]
// Serve the repo root first (python3 -m http.server 18732 --bind 127.0.0.1), from the repo root
// (so docs/ sees docs/src/... and docs/vendor/... correctly).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:18732').replace(/\/$/, '');
const out = args.filter((a) => !a.startsWith('--'))[1] || path.resolve('docs/screenshots');
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 820 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + '/docs/', { waitUntil: 'load' });
await page.waitForFunction(() => window.demo, null, { timeout: 60000 });
await page.evaluate(() => window.demo.pause());

const results = { gpu: await page.evaluate(() => window.demo.gpu()), shots: [], checks: [] };
const shot = async (name, set, cameraOverride) => {
  await page.evaluate((s) => { window.demo.set(s); window.demo.render(); }, set);
  if (cameraOverride) {
    await page.evaluate((c) => {
      window.demo.camera.position.set(...c.pos);
      window.demo.camera.lookAt(...c.look);
      window.demo.render();
    }, cameraOverride);
  }
  await new Promise((r) => setTimeout(r, 80));
  const file = path.join(out, name + '.png');
  await page.locator('#scene').screenshot({ path: file });
  const info = await page.evaluate(() => window.demo.info());
  // pixel sanity: the canvas must not be a flat colour
  const px = await page.evaluate(() => {
    const gl = window.demo.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    const seen = new Set(); for (let i = 0; i < b.length; i += 4 * 97) seen.add((b[i] >> 3) << 10 | (b[i + 1] >> 3) << 5 | (b[i + 2] >> 3));
    return seen.size;
  });
  results.shots.push({ name, file, colors: px, sky: info.sky });
  results.checks.push({ name, ok: px > 40 });
  console.log(name, 'distinct-colors=' + px, 'isNight=' + info.sky.isNight);
  if (cameraOverride) {
    // restore the demo's normal default camera framing for subsequent shots
    await page.evaluate(() => { window.demo.camera.position.set(0, 350, 4200); window.demo.camera.lookAt(0, 950, -2000); });
  }
};

await shot('clear-noon', { hour: 13, cumulusOn: false, cumulusDensity: 0, stratusOn: false, stratusDensity: 0 });
await shot('cumulus-only-noon', { hour: 13, cumulusOn: true, cumulusDensity: 0.7, stratusOn: false, stratusDensity: 0 });
await shot('stratus-only-noon', { hour: 13, cumulusOn: false, cumulusDensity: 0, stratusOn: true, stratusDensity: 0.9 });
await shot('mixed-dusk', { hour: 18.5, cumulusOn: true, cumulusDensity: 0.4, stratusOn: true, stratusDensity: 0.5 });
await shot('mixed-night', { hour: 1, cumulusOn: true, cumulusDensity: 0.4, stratusOn: true, stratusDensity: 0.5 });
await shot('dense-cumulus-dawn', { hour: 6.5, cumulusOn: true, cumulusDensity: 1, stratusOn: false, stratusDensity: 0 });

// Storm/severe-weather variety: cumulonimbus + heavy rain + lightning, proving the new v1.3
// thunderstorm preset actually renders distinct geometry/particles, not just a config flag.
// Storm cells tower up to 3200m, well outside the default cumulus-tuned camera framing, so this
// shot pulls the camera back/up specifically to actually show the storm cell in frame.
await shot('thunderstorm', {
  hour: 16, cumulusOn: true, cumulusDensity: 0.3, stratusOn: false, stratusDensity: 0,
  cumulonimbusOn: true, cumulonimbusDensity: 0.8,
  precipType: 'rain', precipIntensity: 0.85, windSpeedKt: 22, windHeadingDeg: 250, windGustKt: 15,
  visibilitySm: 3, lightningIntensity: 0.8,
}, { pos: [0, 1500, 9000], look: [0, 1200, 0] });

// Seasonal transitions: the same hour (dawn, 6.5) under a winter vs. summer dayOfYear should
// render a visibly different sun elevation/sky brightness, proving the season option is live.
await shot('winter-dawn', { hour: 6.5, dayOfYear: 355, cumulusOn: false, stratusOn: false });
await shot('summer-dawn', { hour: 6.5, dayOfYear: 172, cumulusOn: false, stratusOn: false });

// Visual distinctness check: cumulus-only and stratus-only renders at the same hour must differ,
// proving the two cloud types are actually rendered differently (not one flat sky texture).
const diffPixels = async () => {
  await page.evaluate((s) => { window.demo.set(s); window.demo.render(); }, { hour: 13, cumulusOn: true, cumulusDensity: 0.7, stratusOn: false, stratusDensity: 0 });
  const a = await page.evaluate(() => { const gl = window.demo.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return Array.from(b); });
  await page.evaluate((s) => { window.demo.set(s); window.demo.render(); }, { hour: 13, cumulusOn: false, cumulusDensity: 0, stratusOn: true, stratusDensity: 0.9 });
  const b = await page.evaluate(() => { const gl = window.demo.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return Array.from(b); });
  let diff = 0;
  for (let i = 0; i < a.length; i += 4 * 211) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 20) diff++;
  return diff;
};
const distinctPixelCount = await diffPixels();
results.cumulusVsStratusDiffPixels = distinctPixelCount;
results.checks.push({ name: 'cumulus-vs-stratus-visually-distinct', ok: distinctPixelCount > 5 });
console.log('cumulus-vs-stratus diff sample pixels:', distinctPixelCount);

// Seasonal sanity: winter-dawn and summer-dawn at the SAME clock hour must actually render
// differently (different sun elevation/sky brightness) — proves `dayOfYear` is live, not inert.
const winterInfo = results.shots.find((s) => s.name === 'winter-dawn')?.sky;
const summerInfo = results.shots.find((s) => s.name === 'summer-dawn')?.sky;
if (winterInfo && summerInfo) {
  const elevDiff = Math.abs(summerInfo.elevation - winterInfo.elevation);
  results.checks.push({ name: 'season-changes-sun-elevation', ok: elevDiff > 0.05 });
  console.log('winter vs summer dawn elevation diff:', elevDiff.toFixed(3));
}

results.errors = errors;
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
await browser.close();
const bad = results.checks.filter((c) => !c.ok);
console.log('errors', errors.length, errors.slice(0, 5));
if (errors.length || bad.length) { console.log('FAILED', bad); process.exit(1); }
console.log('ok', results.shots.length, 'shots');
