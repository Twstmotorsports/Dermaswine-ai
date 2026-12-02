import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const PREFIX = 'dermaswine-screening-image:';

const isStoredImage = (uri) => Platform.OS === 'web' && typeof uri === 'string' && uri.startsWith(PREFIX);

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

export async function persistScreeningImage(uri, recordId) {
  if (Platform.OS !== 'web' || !/^(blob:|data:image\/)/.test(uri)) return uri;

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

  if (!stored) return uri;
  return resolved?.reference === uri ? resolved.objectUrl : '';
}
