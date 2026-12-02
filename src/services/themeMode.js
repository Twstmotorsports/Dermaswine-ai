import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyThemePalette, darkColors, lightColors } from '../theme';

const THEME_STORAGE_KEY = '@dermaswine/theme_v2';

const ThemeContext = createContext({
  dark: false,
  isDark: false,
  colors: lightColors,
  setDark: () => {},
  toggleDark: () => {},
});

export function ThemeProvider({ children }) {
  const [dark, setDarkState] = useState(false);

  useEffect(() => {
    applyThemePalette(false);
    void AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((val) => {
        if (val === 'dark') {
          applyThemePalette(true);
          setDarkState(true);
        } else {
          applyThemePalette(false);
          setDarkState(false);
        }
      })
      .catch(() => {});
  }, []);

  const setDark = (next) => {
    const nextDark = Boolean(next);
    applyThemePalette(nextDark);
    setDarkState(nextDark);
    void AsyncStorage.setItem(THEME_STORAGE_KEY, nextDark ? 'dark' : 'light').catch(() => {});
  };

  const toggleDark = () => setDark(!dark);

  const palette = dark ? darkColors : lightColors;

  return (
    <ThemeContext.Provider
      value={{ dark, isDark: dark, colors: palette, setDark, toggleDark }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useAppTheme = () => useContext(ThemeContext);
