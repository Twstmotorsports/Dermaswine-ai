import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function IconButton({
  icon,
  onPress,
  size = 20,
  variant = 'surface',
  color,
  accessibilityLabel,
  style,
}) {
  const { colors } = useAppTheme();

  const palette = {
    surface: {
      bg: colors.surface,
      border: colors.border,
      icon: color || colors.text,
    },
    tinted: {
      bg: colors.light,
      border: colors.border,
      icon: color || colors.primary,
    },
    primary: {
      bg: colors.primary,
      border: colors.primary,
      icon: color || colors.white,
    },
    danger: {
      bg: colors.dangerBg,
      border: 'transparent',
      icon: color || colors.danger,
    },
    dark: {
      bg: 'rgba(42, 27, 18, 0.62)',
      border: 'rgba(255,255,255,0.18)',
      icon: color || colors.white,
    },
  }[variant] || {
    bg: colors.surface,
    border: colors.border,
    icon: color || colors.text,
  };

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: palette.bg, borderColor: palette.border },
        pressed && styles.pressed,
        style,
      ]}
    >
      <Ionicons name={icon} size={size} color={palette.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.95 }],
  },
});
