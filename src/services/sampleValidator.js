export const MIN_SWINE_CONFIDENCE = 0.55;
export const AMBIGUITY_CONFIDENCE_CEILING = 0.78;
export const MIN_CONFIDENCE_MARGIN = 0.14;
export const MIN_IMAGE_DIMENSION = 160;
export const MAX_ASPECT_RATIO = 2.6;
export const MIN_IMAGE_BYTES = 4096;

/**
 * Gate 1: Pre-inference check on image dimensions, aspect ratio, and file size.
 * Rejects obvious non-sample inputs (tiny icons, tall screenshots, blank files)
 * before sending to the model or assigning any grade.
 */
export const validateImageInput = ({ uri = '', width = 0, height = 0, fileSize = 0 } = {}) => {
  if (!uri || typeof uri !== 'string') {
    return {
      valid: false,
      code: 'MISSING_IMAGE',
      reason: 'No readable image was provided. Select or capture a clear photo of swine skin.',
    };
  }

  if (fileSize > 0 && fileSize < MIN_IMAGE_BYTES) {
    return {
      valid: false,
      code: 'FILE_TOO_SMALL',
      reason: 'This file is too small to screen. Choose a larger photo of the affected skin.',
    };
  }

  if (width > 0 && height > 0) {
    const minSide = Math.min(width, height);
    const maxSide = Math.max(width, height);
    const ratio = maxSide / Math.max(1, minSide);

    if (minSide < MIN_IMAGE_DIMENSION) {
      return {
        valid: false,
        code: 'LOW_RESOLUTION',
        reason: `This image (${width} × ${height} px) is too small to screen. Choose a higher-resolution photo.`,
      };
    }

    if (ratio > MAX_ASPECT_RATIO) {
      return {
        valid: false,
        code: 'INVALID_ASPECT',
        reason: 'This photo is too narrow or wide to screen. Upload the original photo or crop it around the affected skin.',
      };
    }
  }

  return { valid: true };
};

/**
 * Gate 2: Refuse to grade or save when condition scores are too low or too close.
 */
export const validateDetectionResult = (result) => {
  if (!result || !result.label) {
    return {
      valid: false,
      code: 'NO_PIG_DETECTED',
      reason: 'The AI could not confidently identify a skin condition in this photo.',
      confidence: 0,
    };
  }

  const confidence = Number(result.confidence) || 0;
  const pct = Math.round(confidence * 100);
  const minPct = Math.round(MIN_SWINE_CONFIDENCE * 100);

  if (confidence < MIN_SWINE_CONFIDENCE) {
    return {
      valid: false,
      code: 'LOW_CONFIDENCE_NON_PIG',
      reason: `The top condition score was ${pct}%. The app requires at least ${minPct}% to complete a screening.`,
      confidence,
    };
  }

  const topAlt = Array.isArray(result.alternatives) ? result.alternatives[0] : null;
  const altConf = Number(topAlt?.confidence) || 0;
  const margin = confidence - altConf;

  if (topAlt && confidence < AMBIGUITY_CONFIDENCE_CEILING && margin < MIN_CONFIDENCE_MARGIN) {
    return {
      valid: false,
      code: 'AMBIGUOUS_SUBJECT',
      reason: `The two highest condition scores were too close to complete a screening (${pct}% and ${Math.round(
        altConf * 100
      )}%).`,
      confidence,
    };
  }

  return { valid: true, confidence };
};

/**
 * Detects when YOLOService threw a "no skin condition detected" error
 * so the UI can present the incomplete screening modal
 * instead of a generic failure alert.
 */
export const isNoSwineDetectionError = (error) => {
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    msg.includes('could not confidently identify') ||
    msg.includes('could not identify a skin condition') ||
    msg.includes('no detection') ||
    msg.includes('not a pig')
  );
};
