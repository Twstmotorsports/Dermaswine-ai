import { Platform } from 'react-native';
import { ScanError, normalizePayload, parseHttpResponse } from './scanResult';

export const CLASS_NAMES = [
  'healthy',
  'exudative_epidermitis',
  'sarcoptic_mange',
  'swine_pox',
];

/**
 * V2 inference client.
 *
 * The backend (FastAPI /predict or the Gradio Space `predict_v2` endpoint) is
 * authoritative for the final prediction. This client sends the original,
 * uncropped, uncompressed image and returns the backend's decision unchanged:
 * no client-side confidence thresholds, no label overrides, no second pass.
 *
 * EXPO_PUBLIC_INFERENCE_URL     -> FastAPI URL when EXPO_PUBLIC_INFERENCE_BACKEND=fastapi
 * EXPO_PUBLIC_HF_SPACE_URL      -> Hugging Face Space base URL (Gradio)
 */

const INFERENCE_URL = process.env.EXPO_PUBLIC_INFERENCE_BACKEND === 'fastapi'
  ? (process.env.EXPO_PUBLIC_INFERENCE_URL || '').trim()
  : '';

const normalizeSpaceUrl = (value) => {
  const raw = String(value || '')
    .trim()
    .replace(/\/+$/, '');
  if (!raw) return 'https://johnnysins123-ddermaai.hf.space';
  const pageMatch = raw.match(/huggingface\.co\/spaces\/([^/]+)\/([^/?#]+)/i);
  if (pageMatch) {
    return `https://${pageMatch[1].toLowerCase()}-${pageMatch[2].toLowerCase()}.hf.space`;
  }
  return raw;
};

const HF_SPACE_URL = normalizeSpaceUrl(process.env.EXPO_PUBLIC_HF_SPACE_URL);

const FASTAPI_TIMEOUT_MS = 60000;
const GRADIO_TIMEOUT_MS = 120000;

export const isRemoteInferenceEnabled = Boolean(INFERENCE_URL || HF_SPACE_URL);
export const isHuggingFaceInferenceEnabled = Boolean(HF_SPACE_URL && !INFERENCE_URL);

export const normalizeClassLabel = (value) => {
  const key = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (CLASS_NAMES.includes(key)) return key;
  if (key.includes('healthy')) return 'healthy';
  if (key.includes('exudative') || key.includes('greasy')) {
    return 'exudative_epidermitis';
  }
  if (key.includes('mange') || key.includes('scabies')) return 'sarcoptic_mange';
  if (key.includes('pox')) return 'swine_pox';
  return null;
};

const fileMeta = (uri) => {
  const extension = (String(uri).split('?')[0].split('.').pop() || '').toLowerCase();
  if (['png', 'webp'].includes(extension)) {
    return { extension, type: `image/${extension}` };
  }
  return { extension: 'jpg', type: 'image/jpeg' };
};

const appendImage = async (formData, uri, fieldName = 'file') => {
  const { extension, type } = fileMeta(uri);
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    const blob = await response.blob();
    formData.append(fieldName, blob, `skin.${extension}`);
    return;
  }
  formData.append(fieldName, {
    uri,
    name: `skin.${extension}`,
    type,
  });
};

const abortError = (message) => Object.assign(new Error(message), { name: 'AbortError' });

/**
 * Send multipart form data.
 *
 * Expo SDK 58 installs `expo/fetch` as the global fetch. That implementation
 * only accepts Blob/File parts, not React Native's `{ uri, name, type }`
 * file parts, so native uploads go through XMLHttpRequest instead. Web keeps
 * using fetch because the image is appended as a Blob there.
 */
const postMultipart = async (url, formData, signal, timeoutMs) => {
  if (Platform.OS === 'web') {
    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      signal,
    });
    return {
      ok: response.ok,
      status: response.status,
      body: await response.text(),
    };
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // The request may already be closed.
      }
    };

    xhr.open('POST', url);
    xhr.timeout = timeoutMs;
    xhr.onload = () => {
      finish(resolve, {
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        body: xhr.responseText,
      });
    };
    xhr.onerror = () => {
      finish(reject, new Error('Network request failed. Check your connection.'));
    };
    xhr.ontimeout = () => {
      finish(reject, abortError('Request timed out.'));
    };
    xhr.onabort = () => {
      finish(reject, abortError('Request aborted.'));
    };

    if (signal) {
      if (signal.aborted) {
        finish(reject, abortError('Request aborted.'));
        return;
      }
      signal.addEventListener('abort', onAbort);
    }

    try {
      xhr.send(formData);
    } catch {
      finish(reject, new Error('Could not start the upload.'));
    }
  });
};

const parseSseEvents = (text) => {
  const events = [];
  const blocks = String(text || '').split(/\r?\n\r?\n/);

  blocks.forEach((block) => {
    let event = 'message';
    const dataLines = [];

    block.split(/\r?\n/).forEach((line) => {
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    });

    if (dataLines.length) {
      events.push({ event, data: dataLines.join('\n') });
    }
  });

  return events;
};

/** Map low-level failures to a typed ScanError (never leaks raw internals). */
const toScanError = (error) => {
  if (error instanceof ScanError) return error;
  if (error?.name === 'AbortError') {
    return new ScanError('timeout', 'The AI service timed out. Check your connection and try again.');
  }
  return new ScanError(
    'network',
    'Could not reach the AI service. Check your connection and try again.'
  );
};

const clientFields = (meta = {}) => ({
  image_id: String(meta.imageId || ''),
  pig_id: String(meta.pigId || ''),
  capture_session_id: String(meta.captureSessionId || ''),
  subject_confirmed: Boolean(meta.subjectConfirmed),
});

const callHuggingFaceSpace = async (imageUri, meta) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GRADIO_TIMEOUT_MS);
  const fields = clientFields(meta);

  try {
    const uploadForm = new FormData();
    await appendImage(uploadForm, imageUri, 'files');
    const uploadResponse = await postMultipart(
      `${HF_SPACE_URL}/gradio_api/upload`,
      uploadForm,
      controller.signal,
      GRADIO_TIMEOUT_MS
    );
    if (!uploadResponse.ok) {
      throw new ScanError('server', `The AI service could not accept the image (${uploadResponse.status}).`);
    }

    let uploadPayload;
    try {
      uploadPayload = JSON.parse(uploadResponse.body);
    } catch {
      throw new ScanError('invalid_response', 'The AI service returned an unreadable upload response.');
    }
    const uploadedPath = Array.isArray(uploadPayload)
      ? uploadPayload[0]
      : uploadPayload?.files?.[0] || uploadPayload?.path;
    if (!uploadedPath) {
      throw new ScanError('invalid_response', 'The AI service did not return an uploaded image path.');
    }

    const startResponse = await fetch(`${HF_SPACE_URL}/gradio_api/call/predict_v2`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          { path: uploadedPath, meta: { _type: 'gradio.FileData' } },
          fields.image_id,
          fields.pig_id,
          fields.capture_session_id,
          fields.subject_confirmed,
        ],
      }),
      signal: controller.signal,
    });
    if (!startResponse.ok) {
      throw new ScanError('server', `The AI service could not start the analysis (${startResponse.status}).`);
    }
    const eventId = (await startResponse.json())?.event_id;
    if (!eventId) {
      throw new ScanError('invalid_response', 'The AI service did not return a job id.');
    }

    const streamResponse = await fetch(
      `${HF_SPACE_URL}/gradio_api/call/predict_v2/${eventId}`,
      { signal: controller.signal }
    );
    if (!streamResponse.ok) {
      throw new ScanError('server', `The AI service returned ${streamResponse.status}.`);
    }

    const events = parseSseEvents(await streamResponse.text());
    if (events.some((event) => event.event === 'error')) {
      throw new ScanError('server', 'The AI service reported an error. Please try again.');
    }
    const completeEvent = events.find((event) => event.event === 'complete');
    if (!completeEvent) {
      throw new ScanError('invalid_response', 'The AI service did not return a result.');
    }

    let payload;
    try {
      payload = JSON.parse(completeEvent.data);
    } catch {
      throw new ScanError('invalid_response', 'The AI service returned an unreadable result.');
    }
    return normalizePayload(Array.isArray(payload) ? payload[0] : payload);
  } catch (error) {
    throw toScanError(error);
  } finally {
    clearTimeout(timeout);
  }
};

const callFastApiInference = async (imageUri, meta) => {
  const formData = new FormData();
  await appendImage(formData, imageUri);
  const fields = clientFields(meta);
  Object.entries(fields).forEach(([key, value]) => formData.append(key, String(value)));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FASTAPI_TIMEOUT_MS);

  try {
    const response = await postMultipart(
      INFERENCE_URL,
      formData,
      controller.signal,
      FASTAPI_TIMEOUT_MS
    );
    return parseHttpResponse(response);
  } catch (error) {
    throw toScanError(error);
  } finally {
    clearTimeout(timeout);
  }
};

export const initYOLOv8 = async () => null;

/**
 * Run one analysis. Resolves to the normalized scan result
 * (outcome: possible_disease | no_visible_signs | inconclusive) or throws a
 * ScanError (kind: rejected | network | timeout | server | invalid_response).
 * `meta`: { imageId, pigId, captureSessionId } - echoed for field evaluation.
 */
export const detect = async (imageUri, meta = {}) => {
  if (INFERENCE_URL) {
    return callFastApiInference(imageUri, meta);
  }

  if (HF_SPACE_URL) {
    return callHuggingFaceSpace(imageUri, meta);
  }

  throw new ScanError(
    'server',
    'No inference service is configured. Set EXPO_PUBLIC_HF_SPACE_URL or EXPO_PUBLIC_INFERENCE_URL.'
  );
};

export const DISEASE_INFO = {
  healthy: {
    id: 'healthy',
    title: 'Healthy',
    shortName: 'Healthy Skin',
    severity: 'none',
    summary:
      'No visible signs of the supported skin diseases (Exudative Epidermitis, Sarcoptic Mange, Swine Pox) were detected in this photo. This does not confirm that the pig is healthy or disease-free.',
    treatment: 'No treatment is indicated by this screening. Consult a veterinarian if you have concerns.',
    management:
      'Maintain clean, dry pens, adequate ventilation, and routine skin checks at every growth stage.',
    biosecurity:
      'Keep visitor and vehicle protocols, disinfect shared equipment, and quarantine new stock for 14-21 days.',
  },
  exudative_epidermitis: {
    id: 'exudative_epidermitis',
    title: 'Exudative Epidermitis',
    shortName: 'Greasy Pig Disease',
    severity: 'high',
    summary:
      'Bacterial skin infection caused by Staphylococcus hyicus, most common in weaned piglets. Presents as greasy exudate, crusting, and dark lesions.',
    treatment:
      'Antibiotic therapy prescribed by a veterinarian (e.g. penicillin or tetracycline), topical antiseptics, and supportive fluids for severe cases.',
    management:
      'Reduce stress at weaning, avoid mixing litters, control humidity, disinfect pens, and correct nutritional deficiencies such as zinc.',
    biosecurity:
      'Isolate affected pigs, disinfect equipment between pens, restrict visitor access, and screen incoming piglets before introduction.',
  },
  sarcoptic_mange: {
    id: 'sarcoptic_mange',
    title: 'Sarcoptic Mange',
    shortName: 'Scabies',
    severity: 'high',
    summary:
      'Highly contagious parasitic skin disease caused by Sarcoptes scabiei mites. Causes intense itching, redness, thickened skin, and crusts around the ears and flanks.',
    treatment:
      'Ivermectin or moxidectin under veterinary supervision, repeated per label interval; treat all in-contact animals, not only affected ones.',
    management:
      'Treat the whole herd, clean and disinfect housing, replace bedding, and re-check sentinel animals after treatment.',
    biosecurity:
      'Quarantine and treat incoming animals, avoid sharing equipment with untested farms, and maintain rodent and wildlife control.',
  },
  swine_pox: {
    id: 'swine_pox',
    title: 'Swine Pox',
    shortName: 'Swine Pox',
    severity: 'medium',
    summary:
      'Viral skin disease producing vesicles, papules, and scabs, usually mild but economically important in young pigs. Spreads by contact and biting arthropods.',
    treatment:
      'No specific antiviral treatment. Provide supportive care and treat secondary bacterial infections under veterinary advice.',
    management:
      'Isolate affected pigs, keep bedding clean and dry, reduce mixing, and support recovery with adequate nutrition and water.',
    biosecurity:
      'Control lice, flies, and rodents, quarantine new animals, disinfect premises, and consider vaccination where endemic.',
  },
};

export const getRecommendations = (disease) => {
  const key = String(disease || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (key === 'inconclusive') {
    return {
      id: 'inconclusive',
      title: 'Inconclusive',
      shortName: 'Retake recommended',
      severity: 'unknown',
      summary: 'The model could not reach a reliable result for this photo.',
      treatment: 'Retake the photo in bright, even light or consult a veterinarian.',
      management: 'Hold the camera 15-30 cm from the affected skin area.',
      biosecurity: 'Maintain standard farm biosecurity protocols.',
    };
  }
  const info = DISEASE_INFO[key];
  if (!info) {
    return {
      id: 'unknown',
      title: 'Unrecognized Result',
      shortName: 'Unknown',
      severity: 'unknown',
      summary: 'The image could not be matched to a known class.',
      treatment: 'Consult a veterinarian for an in-person diagnosis.',
      management: 'Apply general hygiene and monitoring.',
      biosecurity: 'Maintain standard farm biosecurity protocols.',
    };
  }
  return info;
};

export const FEATURED_CONDITIONS = Object.values(DISEASE_INFO);





export const getRecommendationSnapshot = (disease) => {
  const info = getRecommendations(disease);
  return {
    summary: info.summary,
    treatment: info.treatment,
    management: info.management,
    biosecurity: info.biosecurity,
  };
};

export default {
  CLASS_NAMES,
  DISEASE_INFO,
  FEATURED_CONDITIONS,
  detect,
  getRecommendations,
  getRecommendationSnapshot,
  initYOLOv8,
  isHuggingFaceInferenceEnabled,
  isRemoteInferenceEnabled,
  normalizeClassLabel,
};
