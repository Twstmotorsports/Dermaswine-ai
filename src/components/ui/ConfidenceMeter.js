import React, { useEffect, useState } from 'react';
import { Animated, Easing, View, StyleSheet } from 'react-native';
import AppText from './AppText';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function ConfidenceMeter({
  label = 'Model confidence',
  value = 0,
  color,
  compact = false,
  style,
}) {
  const { colors } = useAppTheme();
  const fillColor = color || colors.primary;
  const clamped = Math.min(1, Math.max(0, Number(value) || 0));
  const percent = Math.round(clamped * 100);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: percent,
      duration: 720,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [percent, progress]);

  const widthInterpolated = progress.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.row}>
        <AppText
          variant={compact ? 'supporting' : 'bodyStrong'}
          color={compact ? colors.text : colors.textMuted}
          numberOfLines={1}
          style={styles.label}
        >
          {label}
        </AppText>
        <AppText
          variant={compact ? 'label' : 'cardTitle'}
          color={compact ? colors.textMuted : colors.text}
        >
          {percent}%
        </AppText>
      </View>
      <View
        style={[
          styles.track,
          { backgroundColor: colors.surfaceSubtle },
          compact && styles.trackCompact,
        ]}
      >
        <Animated.View
          style={[
            styles.fill,
            {
              width: widthInterpolated,
              backgroundColor: fillColor,
              opacity: compact ? 0.78 : 1,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: {
    flex: 1,
    marginRight: 8,
  },
  track: {
    height: 8,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  trackCompact: {
    height: 6,
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
});
