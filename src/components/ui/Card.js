import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { radius, shadow, spacing } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function Card({
  children,
  variant = 'default',
  padding = spacing.card,
  onPress,
  onLongPress,
  style,
  accessibilityLabel,
}) {
  const { colors, dark } = useAppTheme();

  const bg =
    variant === 'subtle'
      ? colors.surfaceSubtle
      : variant === 'tinted'
        ? colors.light
        : colors.surface;
  const borderColor =
    variant === 'outlined' ? colors.borderStrong : colors.border;

  const cardStyle = [
    styles.base,
    !dark && variant === 'default' ? shadow.card : null,
    { backgroundColor: bg, borderColor, padding },
    style,
  ];

  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
});
