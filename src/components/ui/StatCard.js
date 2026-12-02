import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from './AppText';
import Card from './Card';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function StatCard({
  icon,
  label,
  value,
  tint,
  tintBg,
  style,
}) {
  const { colors } = useAppTheme();
  const resolvedTint = tint || colors.primary;

  return (
    <Card style={[styles.card, style]} padding={16}>
      <View style={[styles.iconWrap, { backgroundColor: tintBg || `${resolvedTint}18` }]}>
        <Ionicons name={icon} size={18} color={resolvedTint} />
      </View>
      <AppText variant="pageTitle" style={styles.value}>
        {value}
      </AppText>
      <AppText variant="caption" color={colors.textMuted} style={styles.label}>
        {label}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    marginTop: 12,
    fontSize: 26,
  },
  label: {
    marginTop: 2,
    fontSize: 12.5,
  },
});
