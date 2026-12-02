import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from './AppText';
import { radius, severityColor, severityTint } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function StatusChip({
  label,
  severity,
  tone,
  icon,
  solid = false,
  style,
}) {
  const { colors } = useAppTheme();

  let fg = colors.primary;
  let bg = colors.light;

  if (severity) {
    fg = severityColor(severity);
    bg = severityTint(severity);
  } else if (tone === 'healthy') {
    fg = colors.healthy;
    bg = colors.healthyBg;
  } else if (tone === 'warning') {
    fg = colors.warning;
    bg = colors.warningBg;
  } else if (tone === 'danger') {
    fg = colors.danger;
    bg = colors.dangerBg;
  } else if (tone === 'neutral') {
    fg = colors.textMuted;
    bg = colors.surfaceSubtle;
  }

  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: solid ? fg : bg },
        style,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={12} color={solid ? colors.white : fg} />
      ) : (
        <View style={[styles.dot, { backgroundColor: solid ? colors.white : fg }]} />
      )}
      <AppText
        variant="label"
        color={solid ? colors.white : fg}
        style={styles.text}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: 11.5,
  },
});
