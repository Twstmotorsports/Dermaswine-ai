import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { IMAGE_DIR_NAME, buildImageCandidates, remapDurableUri } from './imageCandidates';

const PREFIX = 'dermaswine-screening-image:';

const isStoredImage = (uri) => Platform.OS === 'web' && typeof uri === 'string' && uri.startsWith(PREFIX);

/** Current app document directory (null on web). */
export const getDocumentDirectory = () =>
  Platform.OS === 'web' ? null : FileSystem.documentDirectory || null;

const nativeImageDir = () => `${FileSystem.documentDirectory}${IMAGE_DIR_NAME}/`;

/** Ordered image sources to try for a saved screening (best first). */
export const getScreeningImageCandidates = (item) => buildImageCandidates(item, getDocumentDirectory());

/** Relative path stored with cloud records so another session on this device can find the file. */
export const localImagePathFor = (uri) =>
  typeof uri === 'string' && uri.includes(`/${IMAGE_DIR_NAME}/`)
    ? `${IMAGE_DIR_NAME}/${uri.split(`/${IMAGE_DIR_NAME}/`).pop()}`
    : '';

async function accessImage(mode, operation) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('dermaswine-screening-images', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('photos', mode);
      const request = operation(transaction.objectStore('photos'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Copy a temporary camera/picker image into app-private persistent storage.
 * Camera and picker URIs live in the OS cache and can be deleted at any time,
 * which is why original scan images used to vanish from history.
 * Returns the durable URI. Idempotent. On native, copy failures fall back to
 * the original URI (logged) so a scan is never lost because of storage errors.
 */
export async function persistScreeningImage(uri, recordId) {
  if (!uri || typeof uri !== 'string') return uri;

  if (Platform.OS !== 'web') {
    if (!/^(file|content):/i.test(uri) || uri.includes(`/${IMAGE_DIR_NAME}/`)) return uri;
    try {
      const dir = nativeImageDir();
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
      const rawExt = (uri.split('?')[0].split('.').pop() || '').toLowerCase();
      const ext = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt) ? rawExt : 'jpg';
      const safeId = String(recordId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_');
      const destination = `${dir}${safeId}.${ext}`;
      await FileSystem.copyAsync({ from: uri, to: destination });
      const info = await FileSystem.getInfoAsync(destination);
      if (!info.exists || !(info.size > 0)) throw new Error('Copied file is empty.');
      return destination;
    } catch (error) {
      console.warn('Could not persist the screening photo; using the temporary file.', error);
      return uri;
    }
  }

  if (!/^(blob:|data:image\/)/.test(uri)) return uri;
  const reference = PREFIX + recordId;
  try {
    const response = await fetch(uri);
    if (!response.ok) throw new Error('Could not read the original photo.');
    const photo = await response.blob();
    await accessImage('readwrite', (store) => store.put(photo, reference));
    return reference;
  } catch (error) {
    throw new Error('Could not save the photo in this browser. Check available storage and try again.', { cause: error });
  }
}

export async function removeScreeningImage(uri = '') {
  if (Platform.OS !== 'web') {
    if (typeof uri === 'string' && uri.includes(`/${IMAGE_DIR_NAME}/`)) {
      await FileSystem.deleteAsync(remapDurableUri(uri, FileSystem.documentDirectory), { idempotent: true });
    }
    return;
  }
  if (!isStoredImage(uri)) return;
  await accessImage('readwrite', (store) => store.delete(uri));
}

export function useScreeningImageUri(uri = '') {
  const stored = isStoredImage(uri);
  const [resolved, setResolved] = useState(null);

  useEffect(() => {
    if (!stored) return;
    let active = true;
    let objectUrl;
    accessImage('readonly', (store) => store.get(uri))
      .then((photo) => {
        if (!active || !photo) return;
        objectUrl = URL.createObjectURL(photo);
        setResolved({ reference: uri, objectUrl });
      })
      .catch((error) => console.warn('Could not open the saved screening photo:', error));

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [stored, uri]);

  if (!stored) return Platform.OS === 'web' ? uri : remapDurableUri(uri, FileSystem.documentDirectory);
  return resolved?.reference === uri ? resolved.objectUrl : '';
}
