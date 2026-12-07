/**
 * Client-side pre-checks only. These never classify anything.
 *
 * The backend performs the authoritative image-quality validation and the
 * final prediction; the old client-side confidence/ambiguity thresholds
 * (0.55 / 0.78 / 0.14) were removed because they contradicted the backend
 * Policy engine.
 */

export const MIN_IMAGE_DIMENSION = 128; // matches backend min_side_reject_px
export const MIN_IMAGE_BYTES = 1024; // matches backend min_file_bytes

export const validateImageInput = ({ uri = '', width = 0, height = 0, fileSize = 0 } = {}) => {
  if (!uri || typeof uri !== 'string') {
    return {
      valid: false,
      code: 'MISSING_IMAGE',
      reason: 'No readable image was provided. Select or capture a clear photo of the pig.',
    };
  }

  if (fileSize > 0 && fileSize < MIN_IMAGE_BYTES) {
    return {
      valid: false,
      code: 'FILE_TOO_SMALL',
      reason: 'This file is too small to analyze. Choose the original photo.',
    };
  }

  if (width > 0 && height > 0 && Math.min(width, height) < MIN_IMAGE_DIMENSION) {
    return {
      valid: false,
      code: 'LOW_RESOLUTION',
      reason: `This image (${width} × ${height} px) is too small to analyze. Use a higher-resolution photo.`,
    };
  }

  return { valid: true };
};
