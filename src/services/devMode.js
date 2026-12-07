import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEV_MODE_KEY = '@dermaswine/dev_mode_v1';

let devEnabled = false;
let hydrated = false;
const listeners = new Set();

const notify = () => {
  listeners.forEach((cb) => {
    try {
      cb(devEnabled);
    } catch {
      // ignore subscriber errors
    }
  });
};

export const hydrateDevMode = async () => {
  if (hydrated) return devEnabled;
  hydrated = true;
  try {
    const val = await AsyncStorage.getItem(DEV_MODE_KEY);
    devEnabled = val === '1';
    notify();
  } catch {
    devEnabled = false;
  }
  return devEnabled;
};

export const isDevMode = () => devEnabled;

export const setDevMode = (next) => {
  devEnabled = Boolean(next);
  hydrated = true;
  notify();
  void AsyncStorage.setItem(DEV_MODE_KEY, devEnabled ? '1' : '0').catch(() => {});
};

export const subscribeToDevMode = (cb) => {
  listeners.add(cb);
  if (!hydrated) void hydrateDevMode();
  return () => listeners.delete(cb);
};

export const useDevMode = () => {
  const [enabled, setEnabled] = useState(devEnabled);
  useEffect(() => subscribeToDevMode(setEnabled), []);
  return [enabled, setDevMode];
};
