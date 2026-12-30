// node tests/check-icon-surge.cjs [web|build/Lively] [3.65]
// An isolated capture page receives synthetic icon positions, never live state.
'use strict';
const { chromium } = require('playwright');
const { resolve, sep } = require('node:path');
const assert = require('node:assert/strict');
const [source = 'web', seconds = '3.65'] = process.argv.slice(2);
const root = resolve(__dirname, '..', source) + sep;
assert.ok(root.startsWith(resolve(__dirname, '..') + sep));

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    headless: true, args: ['--enable-gpu', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const path = resolve(root, decodeURIComponent(url.pathname.slice(1)));
      return url.origin === 'http://localhost' && path.startsWith(root) && !/state\.(js|json)$/.test(path)
        ? route.fulfill({ path }).catch(() => route.abort()) : route.abort();
    });
    await page.goto('http://localhost/index.html#capture');
    await page.waitForFunction(() => typeof window.frameAt === 'function');
    const values = await page.evaluate(t => {
      const gl = canvas.getContext('webgl2'), width = canvas.width, height = canvas.height;
      const mock = [[96, 168, 48], [96, 320, 56], [96, 472, 64]];
      receiveCharge({ time: Date.now(), width, height, icons: mock, events: [] });
      function sample(enabled) {
        livelyPropertyListener('iconfx', enabled);
        frameAt(t);
        const bytes = new Uint8Array(128 * 128 * 4);
        return mock.map(([x, y, size]) => {
          gl.readPixels(x - 64, height - y - 64, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
          let sum = 0, count = 0;
          for (let i = 0; i < bytes.length; i += 4) {
            const r = Math.hypot((i / 4) % 128 - 63.5, Math.floor(i / 512) - 63.5) / size;
            if (r < .43 || r > .85) continue;
            sum += .2126 * bytes[i] + .7152 * bytes[i + 1] + .0722 * bytes[i + 2];
            count++;
          }
          return sum / count;
        });
      }
      // Subtract the matching background from each frame to exclude the scene's own flash.
      function measure(surge, burst, strength) {
        for (const [k, v] of Object.entries({ surge, burst, strength })) livelyPropertyListener(k, v);
        const bg = sample(false);
        return sample(true).map((v, i) => +(v - bg[i]).toFixed(3));
      }
      const off = measure(false, 100, 85), on = measure(true, 100, 85);
      const noBurst = measure(true, 0, 85), noStrength = measure(true, 100, 0);
      // Reference at the same orbit phase, with the entire surge envelope held at rest.
      // Detect a leaked timing pulse even when every disabled combination leaks equally.
      const realThunder = thunder;
      let quiet;
      try {
        thunder = () => realThunder(0);
        quiet = measure(false, 100, 85);
      } finally { thunder = realThunder; }
      if (gl.isContextLost() || gl.getError()) throw Error('WebGL readback failed');
      return { quiet, off, on, noBurst, noStrength };
    }, Number(seconds));
    console.log(source, seconds + 's, net luminance in three icon rings (0–255)');
    console.table(values);
    assert.deepEqual(errors, []);
    values.quiet.forEach((base, i) => {
      assert.ok(base > 0, 'Missing icon ring ' + i);
      assert.ok(values.on[i] > base * 1.10, 'No clear surge at icon ' + i);
      for (const key of ['off', 'noBurst', 'noStrength'])
        assert.ok(Math.abs(values[key][i] - base) < .1, key + ' leaked a pulse at icon ' + i);
    });
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
