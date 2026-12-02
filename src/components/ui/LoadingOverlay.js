import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import AppText from './AppText';
import { shadow } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function LoadingOverlay({
  visible,
  title = 'Analyzing image…',
  subtitle = 'Running YOLOv8 swine skin screening',
}) {
  const { colors } = useAppTheme();
  if (!visible) return null;

  return (
    <View
      style={[styles.overlay, { backgroundColor: colors.overlay }]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.box, { backgroundColor: colors.surface }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <AppText variant="cardTitle" align="center" style={styles.title}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText
            variant="supporting"
            color={colors.textMuted}
            align="center"
            style={styles.subtitle}
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    zIndex: 100,
  },
  box: {
    borderRadius: 22,
    paddingHorizontal: 28,
    paddingVertical: 24,
    alignItems: 'center',
    minWidth: 230,
    maxWidth: 300,
    ...shadow.raised,
  },
  title: {
    marginTop: 14,
  },
  subtitle: {
    marginTop: 4,
  },
});
