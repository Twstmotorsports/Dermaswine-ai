import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from './AppText';
import { spacing } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function SectionHeader({
  title,
  actionLabel,
  onAction,
  style,
}) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.row, style]}>
      <AppText variant="sectionTitle" style={styles.title} numberOfLines={1}>
        {title}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <AppText variant="label" color={colors.accent} style={styles.actionText}>
            {actionLabel}
          </AppText>
          <Ionicons name="chevron-forward" size={14} color={colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: {
    flex: 1,
    marginRight: spacing.sm,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  actionText: {
    fontSize: 13,
  },
  pressed: {
    opacity: 0.65,
  },
});
