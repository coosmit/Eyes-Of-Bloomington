import { afterEach, expect, test, vi } from 'vitest';
import { loadImports, saveImport } from './importStorage';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

test('persists metadata separately from route and photo assets and reloads edits', async () => {
  const records = new Map();
  let created = false;
  const db = {
    createObjectStore: () => {},
    close: () => {},
    transaction: () => {
      const tx = {};
      tx.objectStore = () => ({
        put: (value, key) => {
          const request = {};
          queueMicrotask(() => { records.set(key, value); tx.oncomplete(); });
          return request;
        },
        get: (key) => {
          const request = {};
          queueMicrotask(() => { request.result = records.get(key); tx.oncomplete(); });
          return request;
        },
        delete: (key) => {
          const request = {};
          queueMicrotask(() => { records.delete(key); tx.oncomplete(); });
          return request;
        },
      });
      return tx;
    },
  };
  vi.stubGlobal('indexedDB', { open: () => {
    const request = { result: db };
    queueMicrotask(() => { if (!created) { created = true; request.onupgradeneeded(); } request.onsuccess(); });
    return request;
  } });
  const journey = { id: 'one', name: 'Walk', date: '', description: '', activity: 'walking', paths: [[[0, 0], [1, 1]]], file: new Blob(['gpx']), markers: [{ id: 'photo', file: new Blob(['photo']), observation: 'A memory' }], shared: null };
  const first = await saveImport(journey, []);
  const metadata = JSON.parse(localStorage.getItem('eyes-of-bloomington:imported-journeys'));
  expect(metadata[0].paths).toBeUndefined();
  expect(metadata[0].markers).toBeUndefined();
  const loaded = await loadImports();
  expect(loaded[0].paths).toEqual(journey.paths);
  expect(loaded[0].markers[0].file.size).toBe(5);
  await saveImport({ ...loaded[0], name: 'Edited' }, loaded);
  expect((await loadImports())[0].name).toBe('Edited');
  expect(records.has(first.assetKey)).toBe(false);
  expect(records.size).toBe(1);
});

test('does not overwrite invalid saved metadata', async () => {
  localStorage.setItem('eyes-of-bloomington:imported-journeys', '{broken');
  await expect(loadImports()).rejects.toThrow();
  expect(localStorage.getItem('eyes-of-bloomington:imported-journeys')).toBe('{broken');
});
