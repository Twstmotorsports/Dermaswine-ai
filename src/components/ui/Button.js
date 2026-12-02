import React from 'react';
import { Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from './AppText';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  size = 'lg',
  style,
  textStyle,
  accessibilityLabel,
}) {
  const { colors, dark } = useAppTheme();
  const isDisabled = disabled || loading;

  const palette = {
    primary: {
      bg: colors.primary,
      bgPressed: colors.primaryPressed,
      text: '#FFFFFF',
      border: colors.primary,
    },
    secondary: {
      bg: colors.light,
      bgPressed: colors.surfaceSubtle,
      text: dark ? colors.text : colors.primary,
      border: colors.border,
    },
    outline: {
      bg: colors.surface,
      bgPressed: colors.surfaceSubtle,
      text: colors.text,
      border: colors.borderStrong,
    },
    danger: {
      bg: colors.dangerBg,
      bgPressed: '#FECACA',
      text: colors.danger,
      border: 'transparent',
    },
    ghost: {
      bg: 'transparent',
      bgPressed: colors.surfaceSubtle,
      text: colors.accent,
      border: 'transparent',
    },
  }[variant] || {
    bg: colors.primary,
    bgPressed: colors.primaryPressed,
    text: '#FFFFFF',
    border: colors.primary,
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        size === 'md' ? styles.md : styles.lg,
        {
          backgroundColor: pressed && !isDisabled ? palette.bgPressed : palette.bg,
          borderColor: palette.border,
        },
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={palette.text} /> : null}
          <AppText
            variant="bodyStrong"
            color={palette.text}
            style={[styles.label, size === 'md' && styles.labelMd, textStyle]}
            numberOfLines={1}
          >
            {label}
          </AppText>
          {iconRight ? (
            <Ionicons name={iconRight} size={17} color={palette.text} />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 18,
  },
  lg: {
    minHeight: 52,
    paddingVertical: 13,
  },
  md: {
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  label: {
    fontSize: 15,
  },
  labelMd: {
    fontSize: 13.5,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
