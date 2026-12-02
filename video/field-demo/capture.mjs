import { chromium } from '../actual/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = path.dirname(fileURLToPath(import.meta.url));
const camera = process.argv.includes('--camera');
const output = path.join(folder, camera ? 'capture-camera' : 'capture-premium');
const exported = process.argv.slice(2).find(arg => arg !== '--camera') || path.join(process.env.TEMP, 'dermaswine-e2e-20261202-fixed-web');
const scenes = JSON.parse(await fs.readFile(path.join(folder, camera ? 'camera-scenes.json' : 'scenes.json'), 'utf8'));
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
await fs.mkdir(output, { recursive: true });
const server = http.createServer(async (req, res) => {
  const requested = path.resolve(exported, '.' + new URL(req.url, 'http://localhost').pathname);
  for (const file of [requested, requested + '.html', path.join(requested, 'index.html')]) {
    if (!file.startsWith(path.resolve(exported) + path.sep)) continue;
    try {
      const bytes = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(bytes);
      return;
    } catch {}
  }
  res.writeHead(404).end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;

try {
  const cameraArgs = ['--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${path.resolve(folder, '../actual/reference/camera-motion.y4m')}`];
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: camera ? cameraArgs : [] });
  const context = await browser.newContext({ viewport: { width: 480, height: 984 }, deviceScaleFactor: 1 });
  const mockRequests = [];
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
    if (!camera || !url.pathname.startsWith('/gradio_api/')) return route.abort('blockedbyclient');
    const headers = {'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    mockRequests.push(url.pathname);
    if (url.pathname.endsWith('/upload')) return route.fulfill({ headers, json: ['/tmp/demo/reference.jpg'] });
    if (url.pathname.endsWith('/v2/detect')) return route.fulfill({ headers, json: { event_id: 'camera-demo' } });
    if (url.pathname.endsWith('/camera-demo')) {
      await new Promise(resolve => setTimeout(resolve, 1400));
      const result = [null, 'Result: Sarcoptic Mange (87%)', 'sarcoptic_mange: 0.87\nswine_pox: 0.56'];
      return route.fulfill({ headers, contentType: 'text/event-stream', body: `event: complete\ndata: ${JSON.stringify(result)}\n\n` });
    }
    return route.abort('blockedbyclient');
  });
  if (camera) await context.addInitScript(() => {
    if (localStorage.getItem('@dermaswine/farms/anonymous')) return;
    const farm = { id: 'reference-farm', name: 'Davao Green Valley Farm', location: 'Davao City', createdAt: Date.now() };
    const pig = { id: 'reference-pig', farmId: farm.id, farmName: farm.name, pigId: 'PIG-014', createdAt: Date.now() };
    localStorage.setItem('@dermaswine/farms/anonymous', JSON.stringify([farm]));
    localStorage.setItem('@dermaswine/pigs/anonymous', JSON.stringify([pig]));
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const frames = [];
  const opened = performance.now();
  const epoch = (performance.timeOrigin + opened) / 1000;
  cdp.on('Page.screencastFrame', frame => {
    void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
    frames.push({ time: frame.metadata.timestamp - epoch, jpeg: Buffer.from(frame.data, 'base64') });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 96, maxWidth: 480, maxHeight: 984, everyNthFrame: 1 });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const active = page.locator('body *:not([inert], [inert] *)');
  const text = value => page.getByText(value, { exact: typeof value === 'string' }).and(active).filter({ visible: true }).first();
  const tab = name => page.getByLabel(name, { exact: true }).and(active).filter({ visible: true }).first();
  const wait = seconds => page.waitForTimeout(seconds * 1000);
  const events = [];
  const chapters = [];
  let begin = 0;
  const time = () => (performance.now() - begin) / 1000;
  const at = seconds => wait(Math.max(0, seconds - time()));
  const tap = async locator => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (box) {
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.evaluate(({ x, y }) => {
        const dot = document.createElement('div');
        Object.assign(dot.style, { position: 'fixed', left: `${x - 14}px`, top: `${y - 14}px`, width: '28px', height: '28px', borderRadius: '50%', background: '#efa56450', border: '2px solid #dc7d3d', zIndex: '99999', pointerEvents: 'none' });
        document.body.appendChild(dot);
        dot.animate([{ opacity: 1, transform: 'scale(.65)' }, { opacity: 0, transform: 'scale(1.65)' }], { duration: 560 }).finished.then(() => dot.remove());
      }, { x, y });
      events.push({ scene: chapters.at(-1)?.id, time: time() });
    }
    await locator.click();
  };
  const scroll = (amount, seconds = 1.4) => page.evaluate(({ amount, seconds }) => {
    let scroller = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) {
      scroller = scroller.parentElement;
    }
    if (!scroller) return;
    const start = scroller.scrollTop;
    const end = Math.min(scroller.scrollHeight - scroller.clientHeight, Math.max(0, start + amount));
    const began = performance.now();
    return new Promise(resolve => {
      const tick = now => {
        const progress = Math.min(1, (now - began) / (seconds * 1000));
        const eased = progress * progress * (3 - 2 * progress);
        scroller.scrollTop = start + (end - start) * eased;
        if (progress < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }, { amount, seconds });
  const shoot = async (id, action) => {
    const scene = scenes.find(item => item.id === id);
    begin = performance.now();
    chapters.push({ id, offset: (begin - opened) / 1000, duration: scene.duration });
    try {
      await action();
    } catch (error) {
      console.log(id, (await page.locator('body').innerText()).slice(0, 2600));
      throw error;
    }
    assert.ok(time() < scene.duration, `${id} ran past the scene boundary`);
    await at(scene.duration);
    console.log(`Captured ${id}`);
  };

  if (camera) {
    await page.goto(`${origin}/detect`);
    await tap(text(/I understand and consent to image capture/));
    await tap(text('I Agree & Continue'));
    await tap(text('Davao Green Valley Farm'));
    await tap(text('PIG-014'));
    await tab('Open Live Camera').scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    await shoot('camera-access', async () => {
      await at(.45); await tap(tab('Open Live Camera'));
      await text('Camera access needed').waitFor();
      await at(1.65);
      await context.grantPermissions(['camera'], { origin });
      if (await text('Grant Camera Permission').isVisible()) await tap(text('Grant Camera Permission'));
      await text('Center the affected skin inside the frame').waitFor();
      await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
      await tab('Switch camera').waitFor();
      await at(5.15); await tap(tab('Pause auto-scan'));
      await text('Paused').waitFor();
    });
    await shoot('camera-scan', async () => {
      await at(.45); await tap(tab('Resume auto-scan'));
      await text('Analyzing…').waitFor();
      await text('Sarcoptic Mange').waitFor();
      await at(5.05); await tap(tab('Pause auto-scan'));
      await text('Paused').waitFor();
      await text('Full Result').waitFor();
    });
    await shoot('camera-save', async () => {
      await at(1.05); await tap(text('Save'));
      await text('Saved').waitFor();
      await at(3.05); await tap(text('Full Result'));
      await text('Screening Result').waitFor();
      await text('Sarcoptic Mange').waitFor();
      await at(4.65); await scroll(550, 2.5);
    });
    assert.ok(mockRequests.some(route => route.endsWith('/camera-demo')), 'Analysis did not complete');
    const records = await page.evaluate(() => JSON.parse(localStorage.getItem('@dermaswine/screenings/anonymous')));
    assert.equal(records[0].pigId, 'PIG-014');
    assert.equal(records[0].imageSource, 'captured');
  } else {
  await page.goto(`${origin}/more`);
  await tap(page.getByRole('switch').nth(1));
  await text('Using sample farms, pigs, and scans').waitFor();
  await tap(tab('Home'));
  await text('Start Screening').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await wait(0.65);
  await shoot('home', async () => {
    await at(2.1); await scroll(350, 1.9);
    await at(5.8); await scroll(-350, 1.5);
  });
  await shoot('farm', async () => {
    await at(0.4); await tap(text('Farms & Pigs'));
    await text('Davao Green Valley Farm').waitFor();
    await at(2.3); await tap(text('Davao Green Valley Farm'));
    await at(3.2); await scroll(285, 1.8);
    await at(6); await text(/PIG-014/).waitFor();
    await scroll(180, 1.25);
  });
  await shoot('consent', async () => {
    await at(0.45); await tap(tab('Scan'));
    await at(1.55); await scroll(140, 1);
    await at(3.3); await tap(text(/I understand and consent to image capture/));
    await at(4.65); await tap(text('I Agree & Continue'));
    await text('Live Camera').waitFor();
    await at(7.5); await scroll(145, 1.2);
  });
  await shoot('scan', async () => {
    await at(0.3); await scroll(425, 2);
    await at(2.6); await tap(text('Davao Green Valley Farm'));
    await at(3.9); await tap(text('PIG-014'));
    await at(5); await scroll(-550, 1.55);
    await at(7.2); await tap(tab('Try sample: Leg & hoof'));
    await text('Screening Result').waitFor();
  });
  await shoot('result', async () => {
    await text('Sarcoptic Mange').waitFor();
    await at(2.0); await scroll(380, 2.8);
    await text('Guidance & Next Steps').waitFor();
    await at(6.5); await scroll(370, 2.7);
    await at(10); await scroll(-145, 1.1);
  });
  await shoot('history', async () => {
    await at(0.3); await tap(tab('Go back'));
    await tap(tab('History'));
    const search = page.getByPlaceholder('Search condition, farm, pig ID, or code');
    await at(2.0); await tap(search);
    await search.pressSequentially('PIG-014', { delay: 105 });
    await at(4.6); await tap(text('Sarcoptic Mange'));
    await text('Screening Result').waitFor();
    await at(7.1); await scroll(260, 1.7);
  });
  await shoot('analytics', async () => {
    await at(0.2); await tap(tab('Go back'));
    await tap(tab('Home'));
    await tap(text('Analytics'));
    await text('History & Analytics').waitFor();
    if (!(await text('Total screenings').isVisible())) await tap(text('Analytics'));
    await text('Total screenings').waitFor();
    await at(2.8); await scroll(530, 3.0);
    await at(6.7); await scroll(425, 1.3);
  });
  await shoot('close', async () => {
    await at(0.4); await tap(tab('Home'));
    await text('Start Screening').waitFor();
    await at(1.4); await scroll(540, 2.8);
    await at(5.0); await scroll(-540, 2.0);
  });
  }
  await wait(0.45);
  assert.deepEqual(errors, []);
  const end = (performance.now() - opened) / 1000;
  await cdp.send('Page.stopScreencast');
  await context.close();
  assert.ok(frames.length > 400, `Only ${frames.length} compositor snapshots were captured`);
  const encoder = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '13', '-pix_fmt', 'yuv420p', path.join(output, 'app.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const exited = once(encoder, 'exit');
  let frame = 0;
  for (let i = 0; i < Math.round(end * 60); i++) {
    while (frames[frame + 1]?.time <= i / 60) frame++;
    if (!encoder.stdin.write(frames[frame].jpeg)) await once(encoder.stdin, 'drain');
  }
  encoder.stdin.end();
  assert.equal((await exited)[0], 0);
  await fs.writeFile(path.join(output, 'timeline.json'), JSON.stringify({ chapters, events: events.filter(event => event.scene), frameTimes: frames.map(frame => frame.time) }, null, 2));
  console.log(`Recorded ${frames.length} browser compositor frames`);
} finally {
  await browser?.close();
  server.close();
}
