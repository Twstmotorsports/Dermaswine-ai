import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

// Run the app services in Node with Android URI handling and disk-backed storage.
const platform = { OS: 'android' };
const mocks = {
  'react-native': 'export const Platform = globalThis.mobileTest.platform',
  'expo-file-system/legacy': 'export const { documentDirectory, makeDirectoryAsync, copyAsync, getInfoAsync } = globalThis.mobileTest.fs',
  '@react-native-async-storage/async-storage': 'export default globalThis.mobileTest.storage',
  './authPersistence': 'export const createAuth = () => null',
};
registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(mocks, name)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(mocks[name]), shortCircuit: true };
    }
    if (context.parentURL?.includes('/src/services/') && /^\.\/\w+$/.test(name)) {
      return next(name + '.js', context);
    }
    return next(name, context);
  },
});
process.env.EXPO_PUBLIC_FIREBASE_API_KEY = '';
process.env.EXPO_PUBLIC_INFERENCE_URL = 'https://stale.invalid/predict';
delete process.env.EXPO_PUBLIC_INFERENCE_BACKEND;
globalThis.mobileTest = { platform };
const { detect } = await import('../src/services/YOLOService.js');
const { toStoredScan } = await import('../src/services/scanResult.js');

test('Android upload uses the Space even with a stale FastAPI URL and reports an offline error', async (t) => {
  const uri = 'file:///camera/test.jpg';
  let sent = false;
  class OfflineXHR {
    open(method, url) {
      assert.equal(method, 'POST');
      assert.equal(url, 'https://johnnysins123-ddermaai.hf.space/gradio_api/upload');
    }
    send(form) {
      assert.deepEqual(form.files, { uri, name: 'skin.jpg', type: 'image/jpeg' });
      sent = true;
      this.onerror();
    }
  }
  t.after(() => { delete globalThis.XMLHttpRequest; });
  globalThis.XMLHttpRequest = OfflineXHR;
  const originalFormData = globalThis.FormData;
  t.after(() => { globalThis.FormData = originalFormData; });
  globalThis.FormData = class {
    append(name, value) { this[name] = value; }
  };
  await assert.rejects(detect(uri), { kind: 'network' });
  assert.ok(sent);
});

test('saved history reloads both versions and original image bytes after camera cache removal', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dermaswine-history-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  globalThis.mobileTest.fs = {
    documentDirectory: pathToFileURL(dir).href + '/',
    makeDirectoryAsync: uri => mkdir(new URL(uri), { recursive: true }),
    copyAsync: ({ from, to }) => copyFile(new URL(from), new URL(to)),
    getInfoAsync: async uri => ({ exists: true, size: (await stat(new URL(uri))).size }),
  };
  globalThis.mobileTest.storage = {
    getItem: key => readFile(join(dir, encodeURIComponent(key)), 'utf8').catch(() => null),
    setItem: (key, value) => writeFile(join(dir, encodeURIComponent(key)), value),
  };
  const { saveScreeningRecord, getScreenings } = await import('../src/services/FirebaseService.js');
  const { getScreeningImageCandidates } = await import('../src/services/screeningImages.js');
  const photo = await readFile(new URL('../assets/disease-reference/healthy.jpg', import.meta.url));
  const cache = join(dir, 'camera.jpg');
  await writeFile(cache, photo);
  const versions = { modelVersion: 'DermaSwine-V2-E1', policyVersion: 'DermaSwine-V2-E1-Policy2' };
  const saved = await saveScreeningRecord({
    predictedDisease: 'healthy', imageUri: pathToFileURL(cache).href,
    ...toStoredScan({ ...versions, outcome: 'no_visible_signs', imageQuality: { status: 'ok', reasons: [] } }),
  });
  assert.equal(saved.success, true);
  await rm(cache);
  const { screenings: [record] } = await getScreenings();
  assert.equal(record.modelVersion, versions.modelVersion);
  assert.equal(record.policyVersion, versions.policyVersion);
  assert.match(record.localImagePath, /^screening-images\//);
  assert.deepEqual(await readFile(new URL(getScreeningImageCandidates(record)[0])), photo);
});
