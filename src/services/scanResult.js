/**
 * Pure helpers for the DermaSwine V2 backend contract (no React Native imports,
 * so they can be unit-tested with plain Node).
 *
 * The backend is authoritative for the final prediction. Nothing here applies a
 * confidence threshold or re-classifies a result: the outcome is derived only
 * from `predicted_class_id` as decided by the server's Policy engine.
 */

export const OUTCOME = {
  DISEASE: 'possible_disease',
  NO_SIGNS: 'no_visible_signs',
  INCONCLUSIVE: 'inconclusive',
};

export const INCONCLUSIVE_LABEL = 'inconclusive';

const CLASS_ID_TO_LABEL = {
  0: 'exudative_epidermitis',
  1: 'healthy',
  2: 'sarcoptic_mange',
  3: 'swine_pox',
};
const SCORE_KEYS = Object.values(CLASS_ID_TO_LABEL);
const DISEASE_KEYS = SCORE_KEYS.filter((key) => key !== 'healthy');

export const DEFAULT_RETAKE_TIPS = [
  'Fill the frame with the affected skin area, about 15-30 cm from the pig.',
  'Use bright, even daylight and avoid harsh shadows or glare.',
  'Hold steady so the photo is sharp, then scan again.',
];

export class ScanError extends Error {
  /**
   * kind: 'rejected' (input not usable) | 'network' | 'timeout' | 'server' |
   *       'invalid_response'
   */
  constructor(kind, message, extra = {}) {
    super(message);
    this.name = 'ScanError';
    this.kind = kind;
    this.code = extra.code || '';
    this.retakeInstructions = extra.retakeInstructions || '';
    this.reasons = extra.reasons || [];
    this.httpStatus = extra.httpStatus || 0;
  }
}

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const safeScore = (value) => (isFiniteNumber(value) && value >= 0 && value <= 1 ? value : 0);

const outcomeForClassId = (classId) => {
  if (classId === -1) return OUTCOME.INCONCLUSIVE;
  if (classId === 1) return OUTCOME.NO_SIGNS;
  if (classId === 0 || classId === 2 || classId === 3) return OUTCOME.DISEASE;
  return null;
};

const normalizeBox = (box) => {
  if (!box) return null;
  const values = [box.x1, box.y1, box.x2, box.y2];
  if (!values.every(isFiniteNumber)) return null;
  const [x1, y1, x2, y2] = values;
  // Results screen expects [left, top, width, height] as fractions.
  return [x1, y1, Math.max(0, x2 - x1), Math.max(0, y2 - y1)];
};

/** Turn a parsed backend payload into the app-level scan result. Throws ScanError. */
export const normalizePayload = (payload, httpStatus = 200) => {
  if (!payload || typeof payload !== 'object') {
    throw new ScanError('invalid_response', 'The AI service returned an unreadable response.', {
      httpStatus,
    });
  }

  if (payload.status === 'subject_uncertain') {
    const info = payload.subject_check || {};
    throw new ScanError(
      'subject_uncertain',
      info.message || 'Could not automatically confirm whether this close-up photo shows a pig.',
      { code: 'SUBJECT_UNCERTAIN', httpStatus }
    );
  }

  if (payload.status === 'unsupported_condition') {
    const info = payload.ood_check || {};
    throw new ScanError(
      'unsupported_condition',
      info.message || 'This photo may show an unsupported skin condition outside the four trained classes.',
      { code: 'POSSIBLE_UNSUPPORTED_CONDITION', httpStatus }
    );
  }

  if (payload.status === 'rejected') {
    const error = payload.error || {};
    throw new ScanError('rejected', error.message || 'This image cannot be analyzed.', {
      code: error.code,
      retakeInstructions: error.retake_instructions,
      reasons: payload.image_quality?.reasons || [],
      httpStatus,
    });
  }

  if (payload.status === 'error') {
    const error = payload.error || {};
    throw new ScanError('server', error.message || 'The AI service reported an error.', {
      code: error.code,
      httpStatus,
    });
  }

  const classId = payload.predicted_class_id;
  const outcome = outcomeForClassId(classId);
  const scoresIn = payload.class_scores;
  if (
    outcome === null ||
    !scoresIn ||
    typeof scoresIn !== 'object' ||
    typeof payload.model_version !== 'string' ||
    typeof payload.policy_version !== 'string'
  ) {
    throw new ScanError('invalid_response', 'The AI service returned an unexpected result.', {
      httpStatus,
    });
  }

  const classScores = {};
  SCORE_KEYS.forEach((key) => {
    classScores[key] = safeScore(scoresIn[key]);
  });

  const label = classId === -1 ? INCONCLUSIVE_LABEL : CLASS_ID_TO_LABEL[classId];

  const topDiseaseScore = safeScore(payload.top_disease_score);
  const confidence = outcome === OUTCOME.NO_SIGNS ? classScores.healthy : topDiseaseScore;

  const alternatives = DISEASE_KEYS.filter((key) => key !== label && classScores[key] > 0)
    .map((key) => ({ label: key, confidence: classScores[key] }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 2);

  const detections = Array.isArray(payload.detections) ? payload.detections : [];
  const matching = detections
    .filter((d) => d && d.label === label)
    .sort((a, b) => (b.confidence || 0) - (a.confidence || 0))[0];

  const quality = payload.image_quality || {};
  const qualityReasons = Array.isArray(quality.reasons) ? quality.reasons : [];

  const retake = [
    ...(Array.isArray(payload.retake_instructions) ? payload.retake_instructions : []),
  ].filter((tip, index, all) => typeof tip === 'string' && tip && all.indexOf(tip) === index);

  return {
    outcome,
    label,
    classId,
    className: String(payload.predicted_class_name || ''),
    confidence,
    classScores,
    alternatives,
    topDiseaseScore,
    secondDiseaseScore: safeScore(payload.second_disease_score),
    ambiguityGap: isFiniteNumber(payload.ambiguity_gap) ? payload.ambiguity_gap : 0,
    uncertaintyReasons: Array.isArray(payload.uncertainty_reasons) ? payload.uncertainty_reasons : [],
    retakeInstructions: outcome === OUTCOME.INCONCLUSIVE && !retake.length ? DEFAULT_RETAKE_TIPS : retake,
    predictionId: String(payload.prediction_id || ''),
    modelVersion: payload.model_version,
    policyVersion: payload.policy_version,
    imageQuality: { status: String(quality.status || 'not_evaluated'), reasons: qualityReasons },
    subjectCheckStatus: String(payload.subject_check?.status || 'not_evaluated'),
    thresholds:
      payload.thresholds && typeof payload.thresholds === 'object'
        ? payload.thresholds
        : null,
    processingTimeMs: isFiniteNumber(payload.processing_time_ms) ? payload.processing_time_ms : null,
    bbox: normalizeBox(matching?.box),
    shadowPolicyDecisions: payload.shadow_policy_decisions || null,
  };
};

/** Parse an HTTP response body from the FastAPI transport. */
export const parseHttpResponse = ({ ok, status, body }) => {
  let payload = null;
  try {
    payload = JSON.parse(body);
  } catch {
    payload = null;
  }

  if (payload && (payload.status === 'rejected' || payload.status === 'error')) {
    return normalizePayload(payload, status);
  }
  if (!ok) {
    throw new ScanError(
      status === 504 ? 'timeout' : 'server',
      status === 503
        ? 'The AI service is not available right now. Please try again shortly.'
        : `The AI service returned an error (${status}). Please try again.`,
      { httpStatus: status }
    );
  }
  return normalizePayload(payload, status);
};

/** Fields saved with each scan so Policy 1 / Policy 2 can be compared offline. */
export const toStoredScan = (result, extra = {}) => ({
  predictionId: result.predictionId,
  scanOutcome: result.outcome,
  modelVersion: result.modelVersion,
  policyVersion: result.policyVersion,
  classScores: result.classScores,
  topDiseaseScore: result.topDiseaseScore,
  secondDiseaseScore: result.secondDiseaseScore,
  ambiguityGap: result.ambiguityGap,
  uncertaintyReasons: result.uncertaintyReasons,
  imageQualityStatus: result.imageQuality.status,
  imageQualityReasons: result.imageQuality.reasons.map((reason) => reason.code || String(reason)),
  subjectCheckStatus: result.subjectCheckStatus || 'not_evaluated',
  thresholds: result.thresholds || null,
  inferenceLatencyMs: result.processingTimeMs,
  shadowPolicyDecisions: result.shadowPolicyDecisions,
  ...extra,
});

export const newCaptureSessionId = (now = Date.now(), random = Math.random) =>
  `cs-${now.toString(36)}-${random().toString(36).slice(2, 8)}`;

export const newImageId = (now = Date.now()) => `img-${now.toString(36)}`;
