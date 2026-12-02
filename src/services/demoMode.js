import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getRecommendations,
  getRecommendationSnapshot,
} from './YOLOService';

const DEMO_STORAGE_KEY = '@dermaswine/demo_mode_v1';

const DAY_MS = 24 * 60 * 60 * 1000;

const createSeedData = () => {
  const now = Date.now();

  const farms = [
    {
      id: 'demo-farm-1',
      ownerId: 'demo',
      name: 'Davao Green Valley Farm',
      farmIdentification: 'DVO-014',
      location: 'Toril, Davao City',
      contact: '+63 917 555 0142',
      notes: 'Grower and finisher pens (demo farm).',
      createdAt: now - 40 * DAY_MS,
      updatedAt: now - 2 * DAY_MS,
    },
    {
      id: 'demo-farm-2',
      ownerId: 'demo',
      name: 'Tagum Heritage Piggery',
      farmIdentification: 'TGM-008',
      location: 'Tagum City, Davao del Norte',
      contact: '+63 918 555 0198',
      notes: 'Weaner and nursery housing (demo farm).',
      createdAt: now - 30 * DAY_MS,
      updatedAt: now - 5 * DAY_MS,
    },
  ];

  const pigs = [
    {
      id: 'demo-pig-1',
      ownerId: 'demo',
      farmId: 'demo-farm-1',
      farmName: 'Davao Green Valley Farm',
      pigId: 'PIG-014',
      breed: 'Large White',
      age: '4 months',
      gender: 'Female',
      weight: '52 kg',
      healthStatus: 'Suspected condition',
      lastScreeningDisease: 'sarcoptic_mange',
      lastScreeningId: 'DEMO-2026-0106',
      lastScreeningAt: now - 1 * DAY_MS,
      notes: 'Mild ear crusting observed during morning check.',
      createdAt: now - 28 * DAY_MS,
      updatedAt: now - 1 * DAY_MS,
    },
    {
      id: 'demo-pig-2',
      ownerId: 'demo',
      farmId: 'demo-farm-1',
      farmName: 'Davao Green Valley Farm',
      pigId: 'PIG-019',
      breed: 'Landrace',
      age: '5 months',
      gender: 'Male',
      weight: '64 kg',
      healthStatus: 'Healthy',
      lastScreeningDisease: 'healthy',
      lastScreeningId: 'DEMO-2026-0105',
      lastScreeningAt: now - 3 * DAY_MS,
      notes: 'Clear skin on routine screening.',
      createdAt: now - 25 * DAY_MS,
      updatedAt: now - 3 * DAY_MS,
    },
    {
      id: 'demo-pig-3',
      ownerId: 'demo',
      farmId: 'demo-farm-1',
      farmName: 'Davao Green Valley Farm',
      pigId: 'PIG-022',
      breed: 'Duroc',
      age: '3 months',
      gender: 'Male',
      weight: '38 kg',
      healthStatus: 'Suspected condition',
      lastScreeningDisease: 'swine_pox',
      lastScreeningId: 'DEMO-2026-0104',
      lastScreeningAt: now - 12 * DAY_MS,
      notes: 'Isolated for follow-up vet inspection.',
      createdAt: now - 20 * DAY_MS,
      updatedAt: now - 12 * DAY_MS,
    },
    {
      id: 'demo-pig-4',
      ownerId: 'demo',
      farmId: 'demo-farm-2',
      farmName: 'Tagum Heritage Piggery',
      pigId: 'TGM-003',
      breed: 'Large White',
      age: '2 months',
      gender: 'Female',
      weight: '22 kg',
      healthStatus: 'Suspected condition',
      lastScreeningDisease: 'exudative_epidermitis',
      lastScreeningId: 'DEMO-2026-0103',
      lastScreeningAt: now - 22 * DAY_MS,
      notes: 'Greasy patches near neck; under vet review.',
      createdAt: now - 24 * DAY_MS,
      updatedAt: now - 22 * DAY_MS,
    },
    {
      id: 'demo-pig-5',
      ownerId: 'demo',
      farmId: 'demo-farm-2',
      farmName: 'Tagum Heritage Piggery',
      pigId: 'TGM-007',
      breed: 'Landrace',
      age: '3 months',
      gender: 'Female',
      weight: '35 kg',
      healthStatus: 'Healthy',
      lastScreeningDisease: 'healthy',
      lastScreeningId: 'DEMO-2026-0102',
      lastScreeningAt: now - 36 * DAY_MS,
      notes: '',
      createdAt: now - 38 * DAY_MS,
      updatedAt: now - 36 * DAY_MS,
    },
  ];

  const screenings = [
    {
      id: 'demo-scr-6',
      ownerId: 'demo',
      screeningId: 'DEMO-2026-0106',
      screeningDate: now - 1 * DAY_MS,
      createdAt: now - 1 * DAY_MS,
      screeningStatus: 'Demo',
      farmId: 'demo-farm-1',
      farmName: 'Davao Green Valley Farm',
      farmIdentification: 'DVO-014',
      pigDocId: 'demo-pig-1',
      pigId: 'PIG-014',
      predictedDisease: 'sarcoptic_mange',
      diseaseTitle: 'Sarcoptic Mange',
      confidence: 0.87,
      alternatives: [
        { label: 'exudative_epidermitis', confidence: 0.09 },
        { label: 'swine_pox', confidence: 0.04 },
      ],
      recommendation: getRecommendationSnapshot('sarcoptic_mange'),
      imageUri: '',
      annotatedImageUrl: '',
      uploadedImageUrl: '',
      imageSource: 'demo',
      userDisplayName: 'Demo Farm Operator',
      userEmail: 'demo@dermaswine.ai',
    },
    {
      id: 'demo-scr-5',
      ownerId: 'demo',
      screeningId: 'DEMO-2026-0105',
      screeningDate: now - 3 * DAY_MS,
      createdAt: now - 3 * DAY_MS,
      screeningStatus: 'Demo',
      farmId: 'demo-farm-1',
      farmName: 'Davao Green Valley Farm',
      farmIdentification: 'DVO-014',
      pigDocId: 'demo-pig-2',
      pigId: 'PIG-019',
      predictedDisease: 'healthy',
      diseaseTitle: 'Healthy Skin',
      confidence: 0.94,
      alternatives: [{ label: 'sarcoptic_mange', confidence: 0.04 }],
      recommendation: getRecommendationSnapshot('healthy'),
      imageUri: '',
      annotatedImageUrl: '',
      uploadedImageUrl: '',
      imageSource: 'demo',
      userDisplayName: 'Demo Farm Operator',
      userEmail: 'demo@dermaswine.ai',
    },
    {
      id: 'demo-scr-4',
      ownerId: 'demo',
      screeningId: 'DEMO-2026-0104',
      screeningDate: now - 12 * DAY_MS,
      createdAt: now - 12 * DAY_MS,
      screeningStatus: 'Demo',
      farmId: 'demo-farm-1',
      farmName: 'Davao Green Valley Farm',
      farmIdentification: 'DVO-014',
      pigDocId: 'demo-pig-3',
      pigId: 'PIG-022',
      predictedDisease: 'swine_pox',
      diseaseTitle: 'Swine Pox',
      confidence: 0.81,
      alternatives: [
        { label: 'sarcoptic_mange', confidence: 0.12 },
        { label: 'healthy', confidence: 0.07 },
      ],
      recommendation: getRecommendationSnapshot('swine_pox'),
      imageUri: '',
      annotatedImageUrl: '',
      uploadedImageUrl: '',
      imageSource: 'demo',
      userDisplayName: 'Demo Farm Operator',
      userEmail: 'demo@dermaswine.ai',
    },
    {
      id: 'demo-scr-3',
      ownerId: 'demo',
      screeningId: 'DEMO-2026-0103',
      screeningDate: now - 22 * DAY_MS,
      createdAt: now - 22 * DAY_MS,
      screeningStatus: 'Demo',
      farmId: 'demo-farm-2',
      farmName: 'Tagum Heritage Piggery',
      farmIdentification: 'TGM-008',
      pigDocId: 'demo-pig-4',
      pigId: 'TGM-003',
      predictedDisease: 'exudative_epidermitis',
      diseaseTitle: 'Exudative Epidermitis',
      confidence: 0.89,
      alternatives: [{ label: 'sarcoptic_mange', confidence: 0.08 }],
      recommendation: getRecommendationSnapshot('exudative_epidermitis'),
      imageUri: '',
      annotatedImageUrl: '',
      uploadedImageUrl: '',
      imageSource: 'demo',
      userDisplayName: 'Demo Farm Operator',
      userEmail: 'demo@dermaswine.ai',
    },
    {
      id: 'demo-scr-2',
      ownerId: 'demo',
      screeningId: 'DEMO-2026-0102',
      screeningDate: now - 36 * DAY_MS,
      createdAt: now - 36 * DAY_MS,
      screeningStatus: 'Demo',
      farmId: 'demo-farm-2',
      farmName: 'Tagum Heritage Piggery',
      farmIdentification: 'TGM-008',
      pigDocId: 'demo-pig-5',
      pigId: 'TGM-007',
      predictedDisease: 'healthy',
      diseaseTitle: 'Healthy Skin',
      confidence: 0.92,
      alternatives: [{ label: 'swine_pox', confidence: 0.05 }],
      recommendation: getRecommendationSnapshot('healthy'),
      imageUri: '',
      annotatedImageUrl: '',
      uploadedImageUrl: '',
      imageSource: 'demo',
      userDisplayName: 'Demo Farm Operator',
      userEmail: 'demo@dermaswine.ai',
    },
    {
      id: 'demo-scr-1',
      ownerId: 'demo',
      screeningId: 'DEMO-2026-0101',
      screeningDate: now - 68 * DAY_MS,
      createdAt: now - 68 * DAY_MS,
      screeningStatus: 'Demo',
      farmId: 'demo-farm-1',
      farmName: 'Davao Green Valley Farm',
      farmIdentification: 'DVO-014',
      pigDocId: 'demo-pig-1',
      pigId: 'PIG-014',
      predictedDisease: 'healthy',
      diseaseTitle: 'Healthy Skin',
      confidence: 0.91,
      alternatives: [{ label: 'sarcoptic_mange', confidence: 0.06 }],
      recommendation: getRecommendationSnapshot('healthy'),
      imageUri: '',
      annotatedImageUrl: '',
      uploadedImageUrl: '',
      imageSource: 'demo',
      userDisplayName: 'Demo Farm Operator',
      userEmail: 'demo@dermaswine.ai',
    },
  ];

  return { farms, pigs, screenings };
};

let enabled = false;
let hydrated = false;
let demoCounter = 0;
let state = createSeedData();

const modeListeners = new Set();
const dataListeners = new Set();

const notifyMode = () => {
  modeListeners.forEach((cb) => {
    try {
      cb(enabled);
    } catch {
      // Ignore listener errors.
    }
  });
};

const notifyData = () => {
  dataListeners.forEach((cb) => {
    try {
      cb(state);
    } catch {
      // Ignore listener errors.
    }
  });
};

export const hydrateDemoMode = async () => {
  if (hydrated) return enabled;
  try {
    const raw = await AsyncStorage.getItem(DEMO_STORAGE_KEY);
    if (raw === 'true') {
      enabled = true;
    }
  } catch {
    // Ignore storage read errors.
  } finally {
    hydrated = true;
    notifyMode();
  }
  return enabled;
};

void hydrateDemoMode();

export const isDemoMode = () => enabled;

export const setDemoMode = (next) => {
  enabled = Boolean(next);
  hydrated = true;
  void AsyncStorage.setItem(DEMO_STORAGE_KEY, enabled ? 'true' : 'false').catch(() => {});
  notifyMode();
};

export const toggleDemoMode = () => {
  setDemoMode(!enabled);
  return enabled;
};

export const subscribeToDemoMode = (callback) => {
  if (typeof callback !== 'function') return () => {};
  modeListeners.add(callback);
  callback(enabled);
  if (!hydrated) {
    void hydrateDemoMode();
  }
  return () => {
    modeListeners.delete(callback);
  };
};

export const subscribeToDemoFarms = (callback) => {
  if (typeof callback !== 'function') return () => {};
  const listener = (next) => callback([...next.farms]);
  dataListeners.add(listener);
  callback([...state.farms]);
  return () => dataListeners.delete(listener);
};

export const subscribeToDemoPigs = (callback) => {
  if (typeof callback !== 'function') return () => {};
  const listener = (next) => callback([...next.pigs]);
  dataListeners.add(listener);
  callback([...state.pigs]);
  return () => dataListeners.delete(listener);
};

export const subscribeToDemoScreenings = (callback) => {
  if (typeof callback !== 'function') return () => {};
  const listener = (next) => callback([...next.screenings]);
  dataListeners.add(listener);
  callback([...state.screenings]);
  return () => dataListeners.delete(listener);
};

export const resetDemoData = () => {
  state = createSeedData();
  demoCounter = 0;
  notifyData();
};

const DEMO_PRESETS = [
  {
    label: 'sarcoptic_mange',
    confidence: 0.88,
    alternatives: [
      { label: 'exudative_epidermitis', confidence: 0.08 },
      { label: 'swine_pox', confidence: 0.04 },
    ],
  },
  {
    label: 'healthy',
    confidence: 0.95,
    alternatives: [{ label: 'sarcoptic_mange', confidence: 0.03 }],
  },
  {
    label: 'exudative_epidermitis',
    confidence: 0.86,
    alternatives: [
      { label: 'sarcoptic_mange', confidence: 0.09 },
      { label: 'swine_pox', confidence: 0.05 },
    ],
  },
  {
    label: 'swine_pox',
    confidence: 0.83,
    alternatives: [
      { label: 'sarcoptic_mange', confidence: 0.11 },
      { label: 'healthy', confidence: 0.06 },
    ],
  },
];

export const runDemoDetection = async () => {
  await new Promise((resolve) => setTimeout(resolve, 650));
  const preset = DEMO_PRESETS[demoCounter % DEMO_PRESETS.length];
  demoCounter += 1;
  return {
    label: preset.label,
    confidence: preset.confidence,
    bbox: [0.18, 0.22, 0.82, 0.78],
    alternatives: preset.alternatives,
    annotatedImageUrl: '',
  };
};

export const saveDemoScreening = async (input = {}) => {
  const predictedDisease = String(input.predictedDisease || input.label || 'healthy');
  const info = getRecommendations(predictedDisease);
  const now = Date.now();
  const screeningId = `DEMO-${String(now).slice(-6)}`;
  const record = {
    id: `demo-scr-${now}`,
    ownerId: 'demo',
    screeningId,
    screeningDate: now,
    createdAt: now,
    updatedAt: now,
    screeningStatus: 'Demo',
    farmId: String(input.farmId || ''),
    farmName: String(input.farmName || ''),
    farmIdentification: String(input.farmIdentification || ''),
    pigDocId: String(input.pigDocId || ''),
    pigId: String(input.pigId || ''),
    predictedDisease,
    diseaseTitle: info.title,
    confidence: Number(input.confidence) || 0,
    alternatives: Array.isArray(input.alternatives) ? input.alternatives : [],
    recommendation: getRecommendationSnapshot(predictedDisease),
    imageUri: String(input.imageUri || ''),
    annotatedImageUrl: String(input.annotatedImageUrl || ''),
    uploadedImageUrl: '',
    imageSource: input.imageSource || 'demo',
    userDisplayName: 'Demo Farm Operator',
    userEmail: 'demo@dermaswine.ai',
  };

  let pigs = state.pigs;
  if (record.pigDocId) {
    const nextStatus = predictedDisease.toLowerCase().includes('healthy')
      ? 'Healthy'
      : 'Suspected condition';
    pigs = state.pigs.map((p) =>
      p.id === record.pigDocId
        ? {
            ...p,
            healthStatus: nextStatus,
            lastScreeningDisease: predictedDisease,
            lastScreeningId: screeningId,
            lastScreeningAt: now,
            updatedAt: now,
          }
        : p
    );
  }

  state = {
    ...state,
    pigs,
    screenings: [record, ...state.screenings],
  };
  notifyData();
  return { success: true, id: record.id, screening: record, demo: true };
};

export const deleteDemoScreening = async (id) => {
  state = {
    ...state,
    screenings: state.screenings.filter((s) => s.id !== id),
  };
  notifyData();
  return { success: true, id };
};

export const saveDemoFarm = async (input = {}) => {
  const name = String(input.name || '').trim();
  if (!name) return { success: false, error: 'Farm name is required.' };
  const now = Date.now();
  const existingId = input.id || null;

  const record = existingId
    ? {
        ...state.farms.find((f) => f.id === existingId),
        ...input,
        name,
        id: existingId,
        updatedAt: now,
      }
    : {
        id: `demo-farm-${now}`,
        ownerId: 'demo',
        name,
        farmIdentification: String(input.farmIdentification || '').trim(),
        location: String(input.location || '').trim(),
        contact: String(input.contact || '').trim(),
        notes: String(input.notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      };

  const farms = existingId
    ? state.farms.map((f) => (f.id === existingId ? record : f))
    : [record, ...state.farms];

  state = { ...state, farms };
  notifyData();
  return { success: true, id: record.id, farm: record };
};

export const deleteDemoFarm = async (id) => {
  state = {
    ...state,
    farms: state.farms.filter((f) => f.id !== id),
    pigs: state.pigs.filter((p) => p.farmId !== id),
  };
  notifyData();
  return { success: true, id };
};

export const saveDemoPig = async (input = {}) => {
  const pigId = String(input.pigId || '').trim();
  const farmId = String(input.farmId || '').trim();
  if (!pigId) return { success: false, error: 'Pig ID is required.' };
  if (!farmId) return { success: false, error: 'Farm selection is required.' };
  const now = Date.now();
  const existingId = input.id || null;

  const record = existingId
    ? {
        ...state.pigs.find((p) => p.id === existingId),
        ...input,
        pigId,
        farmId,
        id: existingId,
        updatedAt: now,
      }
    : {
        id: `demo-pig-${now}`,
        ownerId: 'demo',
        farmId,
        farmName: String(input.farmName || '').trim(),
        pigId,
        breed: String(input.breed || '').trim(),
        age: String(input.age || '').trim(),
        gender: String(input.gender || '').trim(),
        weight: String(input.weight || '').trim(),
        healthStatus: String(input.healthStatus || 'Healthy').trim() || 'Healthy',
        notes: String(input.notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      };

  const pigs = existingId
    ? state.pigs.map((p) => (p.id === existingId ? record : p))
    : [record, ...state.pigs];

  state = { ...state, pigs };
  notifyData();
  return { success: true, id: record.id, pig: record };
};

export const deleteDemoPig = async (id) => {
  state = {
    ...state,
    pigs: state.pigs.filter((p) => p.id !== id),
  };
  notifyData();
  return { success: true, id };
};
