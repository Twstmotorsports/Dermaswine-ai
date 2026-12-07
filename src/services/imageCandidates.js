/**
 * Pure helpers that decide which image sources to try, in order, for a saved
 * screening. Annotated URLs from the old Gradio backend were temporary
 * server files that expire, so they are only used as a last resort.
 */

export const IMAGE_DIR_NAME = 'screening-images';
const WEB_REFERENCE_PREFIX = 'dermaswine-screening-image:';

export const isDurableLocalUri = (uri) =>
  typeof uri === 'string' &&
  (uri.includes(`/${IMAGE_DIR_NAME}/`) || uri.startsWith(WEB_REFERENCE_PREFIX));

/** Re-root a stored durable file URI under the current document directory. */
export const remapDurableUri = (uri, documentDirectory) => {
  if (!documentDirectory || typeof uri !== 'string' || !uri.includes(`/${IMAGE_DIR_NAME}/`)) {
    return uri;
  }
  const name = uri.split(`/${IMAGE_DIR_NAME}/`).pop();
  const root = documentDirectory.endsWith('/') ? documentDirectory : `${documentDirectory}/`;
  return `${root}${IMAGE_DIR_NAME}/${name}`;
};

export const buildImageCandidates = (item = {}, documentDirectory = null) => {
  const out = [];
  const add = (uri) => {
    if (typeof uri === 'string' && uri && !out.includes(uri)) out.push(uri);
  };

  if (item.localImagePath && documentDirectory) {
    const root = documentDirectory.endsWith('/') ? documentDirectory : `${documentDirectory}/`;
    add(`${root}${String(item.localImagePath).replace(/^\/+/, '')}`);
  }
  if (isDurableLocalUri(item.imageUri)) {
    add(remapDurableUri(item.imageUri, documentDirectory));
  }
  add(item.uploadedImageUrl);
  add(item.imageUrl);
  if (!isDurableLocalUri(item.imageUri)) {
    add(item.imageUri);
  }
  if (!documentDirectory && item.screeningId) {
    add(`${WEB_REFERENCE_PREFIX}${item.screeningId}`);
  }
  add(item.annotatedImageUrl);
  return out;
};
