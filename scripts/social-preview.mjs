// Generates docs/social-preview.png from a real render of the live demo (not a mockup): mixed
// cumulus+stratus clouds, light rain, wind drift and a late-afternoon sun — showing off clouds,
// precipitation and lighting together.
//   NODE_PATH=... node scripts/social-preview.mjs [baseUrl]
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const base = (process.argv[2] || 'http://127.0.0.1:18732').replace(/\/$/, '');
const out = path.resolve('docs/social-preview.png');

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(base + '/docs/', { waitUntil: 'load' });
await page.waitForFunction(() => window.demo, null, { timeout: 120000 });
await page.evaluate(() => window.demo.pause());
await page.evaluate(() => window.demo.set({
  hour: 16.5, cumulusOn: true, cumulusDensity: 0.55, stratusOn: true, stratusDensity: 0.4,
  precipType: 'rain', precipIntensity: 0.6, windSpeedKt: 18, windHeadingDeg: 250, visibilitySm: 8,
}));
// Move the camera closer/lower so clouds + rain streaks read clearly at card size, and run the
// precipitation forward a couple of seconds so particles are mid-fall, not all freshly spawned.
await page.evaluate(() => {
  const { camera, scene } = window.demo;
  camera.position.set(300, 500, 1900);
  camera.lookAt(0, 850, -1200);
  // Enlarge the rain streak material just for this still shot so it reads clearly at card size
  // (at normal demo zoom levels it's intentionally subtle, like real distant rain).
  window.demo.precip.group.children[0].material.size *= 2.5;
  for (let i = 0; i < 20; i++) window.demo.precip.update(0.1);
  window.demo.render();
});
// Hide the header/sidebar for a clean preview image of just the 3D render, and make <main> fill
// the exact viewport height (it's normally sized relative to the now-hidden header).
await page.evaluate(() => {
  document.querySelector('header').style.setProperty('display', 'none', 'important');
  document.querySelector('.side').style.setProperty('display', 'none', 'important');
  document.getElementById('stats').style.setProperty('display', 'none', 'important');
  document.querySelector('main').style.setProperty('height', '630px', 'important');
  document.getElementById('view').style.setProperty('width', '100vw', 'important');
});
await page.waitForTimeout(100);
await page.evaluate(() => { window.demo.renderer.setSize(1200, 630, false); window.demo.camera.aspect = 1200 / 630; window.demo.camera.updateProjectionMatrix(); window.demo.render(); });
await page.locator('#scene').screenshot({ path: out });
await browser.close();
console.log('wrote', out);
