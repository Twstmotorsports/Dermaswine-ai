import AsyncStorage from '@react-native-async-storage/async-storage';

const ONBOARDING_KEY = '@dermaswine/onboarded_v1';

let tourActive = false;
let onboarded = true;
let gatePassed = false;
const tourListeners = new Set();

export const hasPassedGate = () => gatePassed;
export const passGate = () => {
  gatePassed = true;
};
export const resetGate = () => {
  gatePassed = false;
};

export const TOUR_STEPS = [
  {
    icon: 'sparkles-outline',
    badge: 'Welcome',
    title: 'Welcome aboard',
    body: 'A quick, interactive tour of DermaSwine AI — takes under one minute. Tap any step bar above or use Next/Back.',
    route: '/',
    position: 'center',
  },
  {
    icon: 'scan-outline',
    badge: 'Home · Hero',
    title: 'Start a screening',
    body: 'Tap Start Screening on the espresso card any time to inspect swine skin and get a preliminary result in seconds.',
    route: '/',
    position: 'bottom',
  },
  {
    icon: 'grid-outline',
    badge: 'Home · Shortcuts',
    title: 'Quick actions',
    body: 'Jump straight to Farms & Pigs or Analytics from the floating white card, or browse all 4 diseases right below it.',
    route: '/',
    position: 'bottom',
  },
  {
    icon: 'scan-circle-outline',
    badge: 'Bottom Nav · Center',
    title: 'One-tap Scan button',
    body: 'This raised center button is always one tap away from every screen so you can start screening immediately.',
    route: '/',
    position: 'bottom',
    pointerSlot: 2, // Center Scan button (0..4)
  },
  {
    icon: 'camera-outline',
    badge: 'Scan Tab',
    title: 'Camera or upload',
    body: 'After agreeing to RA 10173 consent, use Live Camera (auto-scans every 3s) or Upload Photo from your gallery.',
    route: '/detect',
    position: 'bottom',
    pointerSlot: 2,
  },
  {
    icon: 'images-outline',
    badge: 'Scan Tab · Samples',
    title: 'Try a sample photo',
    body: 'No pig nearby? Tap any of the 4 real sample photos under Try a sample to test a full screening result instantly.',
    route: '/detect',
    position: 'bottom',
  },
  {
    icon: 'document-text-outline',
    badge: 'Results',
    title: 'Read the result',
    body: 'Each result shows the annotated lesion box, preliminary confidence, alternatives, and treatment & biosecurity guidance. Always confirm with a vet.',
    route: '/detect',
    position: 'center',
  },
  {
    icon: 'paw-outline',
    badge: 'Farm Tab',
    title: 'Farms, pigs & diseases',
    body: 'Register farms and pigs to track each animal over time, or switch to the Diseases tab for a full reference guide.',
    route: '/farms',
    position: 'bottom',
    pointerSlot: 1, // Farm tab
  },
  {
    icon: 'bar-chart-outline',
    badge: 'History Tab',
    title: 'History & analytics',
    body: 'Search past scans, view record details, check herd health trends in Analytics, and copy reports to share with your vet.',
    route: '/history',
    position: 'bottom',
    pointerSlot: 3, // History tab
  },
  {
    icon: 'ellipsis-horizontal-circle-outline',
    badge: 'More Tab',
    title: 'Preferences & support',
    body: 'Toggle Dark theme, try Demo Mode with sample data, check How It Works, contact us, or replay this tour anytime.',
    route: '/more',
    position: 'bottom',
    pointerSlot: 4, // More tab
  },
  {
    icon: 'checkmark-circle-outline',
    badge: 'All set',
    title: 'You are ready',
    body: 'Tap Start Screening below to run your first skin check.',
    route: '/detect',
    position: 'center',
    isEnd: true,
  },
];

export const isTourActive = () => tourActive;

export const startTour = () => {
  tourActive = true;
  tourListeners.forEach((cb) => {
    try {
      cb(true);
    } catch {
      // Ignore listener error.
    }
  });
};

export const endTour = () => {
  tourActive = false;
  tourListeners.forEach((cb) => {
    try {
      cb(false);
    } catch {
      // Ignore listener error.
    }
  });
};

export const subscribeToTour = (cb) => {
  tourListeners.add(cb);
  cb(tourActive);
  return () => tourListeners.delete(cb);
};

export const loadOnboardingState = async () => {
  try {
    const val = await AsyncStorage.getItem(ONBOARDING_KEY);
    onboarded = val === '1';
  } catch {
    onboarded = true;
  }
  return onboarded;
};

export const markOnboardingDone = async () => {
  onboarded = true;
  try {
    await AsyncStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // Ignore storage error.
  }
};
