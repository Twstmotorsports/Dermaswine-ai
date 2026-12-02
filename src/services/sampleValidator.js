export const MIN_SWINE_CONFIDENCE = 0.65;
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
      title: 'No Image Selected',
      reason: 'No readable image was provided. Select or capture a clear photo of swine skin.',
    };
  }

  if (fileSize > 0 && fileSize < MIN_IMAGE_BYTES) {
    return {
      valid: false,
      code: 'FILE_TOO_SMALL',
      title: 'Not a Valid Pig Sample',
      reason:
        'This file is too small or empty to contain a clear swine skin sample. No screening grade was recorded.',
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
        title: 'Image Resolution Too Low',
        reason: `This image (${width}x${height}px) is too small to verify swine skin. Take a closer, clearer photo of the pig.`,
      };
    }

    if (ratio > MAX_ASPECT_RATIO) {
      return {
        valid: false,
        code: 'INVALID_ASPECT',
        title: 'Not a Valid Pig Sample',
        reason:
          'This image looks like a screenshot or banner rather than a close-up photo of swine skin. No grade was recorded.',
      };
    }
  }

  return { valid: true };
};

/**
 * Gate 2: Post-inference swine subject & confidence restriction.
 * Refuses to grade or save when the model confidence is too low or ambiguous
 * (strong signal that the photo is not a pig or not a clear skin sample).
 */
export const validateDetectionResult = (result) => {
  if (!result || !result.label) {
    return {
      valid: false,
      code: 'NO_PIG_DETECTED',
      title: 'Not a Pig or Valid Sample',
      reason:
        'No recognizable swine skin was detected in this photo. Make sure a pig is clearly visible in frame — no grade was recorded.',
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
      title: 'Not a Valid Pig Sample',
      reason: `The AI could not confirm this is swine skin (match ${pct}%, minimum ${minPct}% required). No screening grade was assigned or saved.`,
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
      title: 'Not a Clear Pig Sample',
      reason: `The subject looks ambiguous (${pct}% vs ${Math.round(
        altConf * 100
      )}%), which usually happens with non-pig objects, blurry shots, or poor lighting. No grade was recorded.`,
      confidence,
    };
  }

  return { valid: true, confidence };
};

/**
 * Detects when YOLOService threw a "no skin condition detected" error
 * so the UI can present the dedicated Not-a-Pig / Invalid Sample modal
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

export const buildNoDetectionRejection = (error) => {
  const raw = String(error?.message || '');
  const closestMatch = raw.match(/closest[^:]*guess[^:]*:\s*([^.(]+)/i);
  const extra = closestMatch
    ? ' The image did not meet the minimum swine-skin detection threshold.'
    : '';
  return {
    valid: false,
    code: 'NO_PIG_DETECTED',
    title: 'Not a Pig or Valid Sample',
    reason: `No recognizable swine skin was detected in this photo.${extra} Please capture a clear close-up of a pig — no grade was recorded.`,
    confidence: 0,
  };
};
