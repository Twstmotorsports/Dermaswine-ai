import test from 'node:test';
import assert from 'node:assert/strict';

import {
  OUTCOME,
  ScanError,
  newCaptureSessionId,
  normalizePayload,
  parseHttpResponse,
  toStoredScan,
} from '../src/services/scanResult.js';
import { validateImageInput } from '../src/services/sampleValidator.js';
import {
  buildImageCandidates,
  isDurableLocalUri,
  remapDurableUri,
} from '../src/services/imageCandidates.js';

const basePayload = (overrides = {}) => ({
  prediction_id: 'pred-123',
  model_version: 'DermaSwine-V2-E1',
  policy_version: 'DermaSwine-V2-E1-Policy2',
  predicted_class_id: 2,
  predicted_class_name: 'Sarcoptic Mange',
  status: 'possible_disease',
  class_scores: {
    exudative_epidermitis: 0.05,
    healthy: 0.0,
    sarcoptic_mange: 0.22,
    swine_pox: 0.12,
  },
  top_disease_score: 0.22,
  second_disease_score: 0.12,
  ambiguity_gap: 0.1,
  uncertainty_reasons: [],
  detections: [
    {
      class_id: 2,
      class_name: 'Sarcoptic Mange',
      label: 'sarcoptic_mange',
      confidence: 0.22,
      box: { x1: 0.1, y1: 0.2, x2: 0.6, y2: 0.8 },
    },
  ],
  image_quality: { status: 'ok', reasons: [] },
  processing_time_ms: 95.4,
  shadow_policy_decisions: {
    policy1: { predicted_class_id: 2, predicted_class_name: 'Sarcoptic Mange' },
    policy2: { predicted_class_id: 2, predicted_class_name: 'Sarcoptic Mange' },
  },
  ...overrides,
});

test('normalizePayload maps disease result without overriding backend thresholds (0.22 < old 0.55)', () => {
  const res = normalizePayload(basePayload());
  assert.equal(res.outcome, OUTCOME.DISEASE);
  assert.equal(res.label, 'sarcoptic_mange');
  assert.equal(res.confidence, 0.22);
  assert.deepEqual(res.bbox, [0.1, 0.2, 0.5, 0.6000000000000001]);
  assert.equal(res.modelVersion, 'DermaSwine-V2-E1');
  assert.equal(res.policyVersion, 'DermaSwine-V2-E1-Policy2');
});

test('normalizePayload maps no_visible_signs (Healthy) outcome', () => {
  const res = normalizePayload(
    basePayload({
      predicted_class_id: 1,
      predicted_class_name: 'Healthy',
      status: 'no_visible_signs',
      class_scores: { exudative_epidermitis: 0.02, healthy: 0.91, sarcoptic_mange: 0.04, swine_pox: 0.0 },
      top_disease_score: 0.04,
      second_disease_score: 0.02,
      ambiguity_gap: 0.02,
      detections: [],
    })
  );
  assert.equal(res.outcome, OUTCOME.NO_SIGNS);
  assert.equal(res.label, 'healthy');
  assert.equal(res.confidence, 0.91);
});

test('normalizePayload maps inconclusive outcome with default or server retake tips', () => {
  const res = normalizePayload(
    basePayload({
      predicted_class_id: -1,
      predicted_class_name: 'Inconclusive',
      status: 'inconclusive',
      top_disease_score: 0.18,
      uncertainty_reasons: ['disease_score_below_threshold'],
      retake_instructions: ['Hold steady.'],
    })
  );
  assert.equal(res.outcome, OUTCOME.INCONCLUSIVE);
  assert.equal(res.label, 'inconclusive');
  assert.deepEqual(res.retakeInstructions, ['Hold steady.']);
});

test('normalizePayload throws ScanError(rejected) on quality rejection', () => {
  assert.throws(
    () =>
      normalizePayload(
        {
          status: 'rejected',
          error: { code: 'CORRUPT_IMAGE', message: 'Bad file', retake_instructions: 'Retake.' },
          image_quality: { status: 'rejected', reasons: [{ code: 'CORRUPT_IMAGE' }] },
        },
        422
      ),
    (err) => err instanceof ScanError && err.kind === 'rejected' && err.code === 'CORRUPT_IMAGE'
  );
});

test('normalizePayload throws ScanError(subject_uncertain) for Subject Verification modal', () => {
  assert.throws(
    () =>
      normalizePayload(
        {
          status: 'subject_uncertain',
          subject_check: { status: 'uncertain', message: 'Confirm pig skin close-up.' },
        },
        200
      ),
    (err) => err instanceof ScanError && err.kind === 'subject_uncertain'
  );
});

test('normalizePayload throws ScanError(unsupported_condition) for Possible Unsupported Condition modal', () => {
  assert.throws(
    () =>
      normalizePayload(
        {
          status: 'unsupported_condition',
          ood_check: { status: 'ood_flagged', message: 'Possible unsupported condition.' },
        },
        200
      ),
    (err) => err instanceof ScanError && err.kind === 'unsupported_condition'
  );
});

test('parseHttpResponse handles 503, 504, 500, and invalid JSON', () => {
  assert.throws(
    () => parseHttpResponse({ ok: false, status: 503, body: '' }),
    (err) => err instanceof ScanError && err.kind === 'server' && err.httpStatus === 503
  );
  assert.throws(
    () => parseHttpResponse({ ok: false, status: 504, body: '' }),
    (err) => err instanceof ScanError && err.kind === 'timeout'
  );
  assert.throws(
    () => parseHttpResponse({ ok: true, status: 200, body: 'not-json' }),
    (err) => err instanceof ScanError && err.kind === 'invalid_response'
  );
});

test('toStoredScan preserves V2 provenance and shadow policy decisions', () => {
  const res = normalizePayload(basePayload());
  const stored = toStoredScan(res, { captureSessionId: 'cs-1', imageId: 'img-1' });
  assert.equal(stored.modelVersion, 'DermaSwine-V2-E1');
  assert.equal(stored.policyVersion, 'DermaSwine-V2-E1-Policy2');
  assert.equal(stored.shadowPolicyDecisions.policy1.predicted_class_id, 2);
  assert.equal(stored.captureSessionId, 'cs-1');
  assert.ok(newCaptureSessionId(1000, () => 0.5).startsWith('cs-'));
});

test('validateImageInput accepts usable photos and rejects only technically invalid inputs', () => {
  assert.equal(validateImageInput({ uri: 'file:///a.jpg', width: 200, height: 200, fileSize: 5000 }).valid, true);
  assert.equal(validateImageInput({ uri: '', width: 200, height: 200 }).code, 'MISSING_IMAGE');
  assert.equal(validateImageInput({ uri: 'file:///a.jpg', width: 400, height: 400, fileSize: 500 }).code, 'FILE_TOO_SMALL');
  assert.equal(validateImageInput({ uri: 'file:///a.jpg', width: 96, height: 400, fileSize: 5000 }).code, 'LOW_RESOLUTION');
});

test('buildImageCandidates and remapDurableUri survive app container restart', () => {
  const oldUri = 'file:///var/mobile/Containers/Data/Application/OLD-UUID/Documents/screening-images/scr-1.jpg';
  const newDocDir = 'file:///var/mobile/Containers/Data/Application/NEW-UUID/Documents/';
  assert.equal(isDurableLocalUri(oldUri), true);
  assert.equal(
    remapDurableUri(oldUri, newDocDir),
    'file:///var/mobile/Containers/Data/Application/NEW-UUID/Documents/screening-images/scr-1.jpg'
  );

  const candidates = buildImageCandidates(
    {
      localImagePath: 'screening-images/scr-1.jpg',
      imageUri: oldUri,
      uploadedImageUrl: 'https://firebasestorage.example/scr-1.jpg',
      annotatedImageUrl: 'https://hf.space/expired.png',
    },
    newDocDir
  );
  assert.equal(
    candidates[0],
    'file:///var/mobile/Containers/Data/Application/NEW-UUID/Documents/screening-images/scr-1.jpg'
  );
  assert.equal(candidates[1], 'https://firebasestorage.example/scr-1.jpg');
  assert.equal(candidates[2], 'https://hf.space/expired.png');
});
