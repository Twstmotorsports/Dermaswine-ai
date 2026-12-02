// Alternate capture proposal: run only after explicit authorization for Playwright.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ORIGIN = 'http://localhost:8082';
const TARGETS = [
  ['home', '/'], ['more', '/more'], ['farms', '/FarmManagement'],
  ['consent', '/detect'], ['history', '/History'], ['analytics', '/Analytics'],
  ['diseases', '/Diseases'], ['disease-detail', '/disease/sarcoptic_mange'],
  ['how-it-works', '/HowItWorks'], ['login', '/Auth'], ['contact', '/Contact'],
  ['camera-consent', '/Camera'], ['results-empty', '/Results'],
];

export function localUrl(route) {
  const url = new URL(route, ORIGIN);
  if (url.origin !== ORIGIN || url.username || url.password) {
    throw new Error('Capture is restricted to the DermaSwine localhost origin.');
  }
  return url.href;
}

function check() {
  assert.equal(localUrl('/History'), ORIGIN + '/History');
  assert.throws(() => localUrl('https://example.com/'));
  assert.throws(() => localUrl('http://localhost:8081/'));
  assert.throws(() => localUrl('http://user:password@localhost:8082/'));
  assert.equal(TARGETS.length, 13);
  console.log('Passed origin restrictions and 13 actual-screen targets. No browser was launched.');
}

async function capture() {
  // No persistent profile, remote debugging connection, native window or existing tab.
  const { chromium } = await import('playwright');
  const directory = path.join(ROOT, 'captures');
  await fs.mkdir(directory, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const context = await browser.newContext({
      viewport: { width: 540, height: 1080 }, deviceScaleFactor: 2,
      permissions: [], recordVideo: { dir: path.join(directory, 'recording'), size: { width: 540, height: 1080 } },
    });
    // Main-frame documents are limited to the known local app. Remote assets are
    // blocked too; this initial pass captures public/guest screens without uploads.
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      const allowed = url.origin === ORIGIN || ['data:', 'blob:'].includes(url.protocol);
      return allowed ? route.continue() : route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('popup', popup => popup.close());
    page.on('pageerror', error => console.log('APP ERROR:', error.stack));
    page.on('console', message => { if(message.type()==='error') console.log('APP CONSOLE:',message.text().slice(0,3000)); });
    page.on('requestfailed', request => console.log('REQUEST FAILED:', new URL(request.url()).origin, new URL(request.url()).pathname, request.failure()?.errorText));
    const initialResponse=await page.goto(localUrl('/'), { waitUntil: 'domcontentloaded' });
    await fs.writeFile(path.join(directory,'initial-response.html'),await initialResponse.text());
    if(process.argv.includes('--diagnose')) {
      await page.waitForTimeout(10000);
      assert.equal(new URL(page.url()).origin, ORIGIN);
      await page.screenshot({path:path.join(directory,'diagnostic.png')});
      console.log('LOCAL PAGE STATE:',JSON.stringify(await page.evaluate(()=>({url:location.href,ready:document.readyState,text:document.body.innerText.slice(0,3000),shadow:document.querySelector('#root')?.shadowRoot?.textContent.slice(0,4000),scripts:[...document.scripts].map(s=>({src:s.src,text:s.textContent.slice(0,6000)}))}))));
      await context.close();
      return;
    }
    await page.getByText('DermaSwine AI', { exact: false }).first().waitFor({ timeout: 90000 });
    const evidence = [];
    for (const [name, route] of TARGETS) {
      await page.goto(localUrl(route), { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(4500); // Allow the app's actual launch animation to finish.
      assert.equal(new URL(page.url()).origin, ORIGIN);
      assert.equal(new URL(page.url()).pathname, new URL(localUrl(route)).pathname);
      const file = path.join(directory, name + '.png');
      await page.screenshot({ path: file, fullPage: false });
      evidence.push({ name, route, url: page.url(), file, viewport: { width: 540, height: 1080 }, source: 'Unmodified running app; fresh guest browser; no sample result injection' });
      console.log('Captured actual app:', name);
    }
    await context.close();
    await fs.writeFile(path.join(directory, 'manifest.json'), JSON.stringify(evidence, null, 2));
  } finally { await browser.close(); }
}

if (process.argv.includes('--check')) check();
else if (process.argv.includes('--capture') || process.argv.includes('--diagnose')) await capture();
else console.log('Use --check for non-browser checks. --capture requires explicit authorization for the alternate browser method.');
