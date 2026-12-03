import React, { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from './AppText';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function Accordion({
  title,
  icon,
  defaultOpen = false,
  children,
  style,
  compact = false,
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
        style,
      ]}
    >
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.header,
          compact && styles.compactHeader,
          pressed && { backgroundColor: colors.surfaceSubtle },
        ]}
      >
        <View style={styles.headerLeft}>
          {icon ? (
            <View style={[styles.iconWrap, { backgroundColor: colors.light }]}>
              <Ionicons name={icon} size={17} color={colors.accent} />
            </View>
          ) : null}
          <AppText variant="cardTitle" style={styles.title}>
            {title}
          </AppText>
        </View>
        <Ionicons
          name={open ? 'remove' : 'add'}
          size={19}
          color={colors.textMuted}
        />
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 54,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  compactHeader: {
    minHeight: 44,
    paddingVertical: 6,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 14.5,
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 2,
  },
});
