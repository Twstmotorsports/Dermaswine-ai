import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
} from 'react-native';
import { useAppTheme } from '../services/themeMode';
import Logo from './Logo';
import { AppText } from './ui';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export default function AnimatedLaunchScreen({ onFinish }) {
  const { colors } = useAppTheme();
  const [containerOpacity] = useState(() => new Animated.Value(1));
  const [contentOpacity] = useState(() => new Animated.Value(0));
  const [contentScale] = useState(() => new Animated.Value(0.94));
  const finishedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const complete = () => {
      if (!finishedRef.current && !cancelled) {
        finishedRef.current = true;
        onFinish?.();
      }
    };

    const run = async () => {
      let reduceMotion = false;
      try {
        reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      } catch {
        reduceMotion = false;
      }

      if (cancelled) return;

      if (reduceMotion) {
        contentOpacity.setValue(1);
        contentScale.setValue(1);
        setTimeout(complete, 220);
        return;
      }

      Animated.sequence([
        Animated.parallel([
          Animated.timing(contentOpacity, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(contentScale, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        Animated.delay(380),
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 220,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start(({ finished }) => {
        if (finished) complete();
      });
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [containerOpacity, contentOpacity, contentScale, onFinish]);

  return (
    <Animated.View
      style={[
        styles.container,
        { backgroundColor: colors.background, opacity: containerOpacity },
      ]}
    >
      <Animated.View
        style={[
          styles.content,
          {
            opacity: contentOpacity,
            transform: [{ scale: contentScale }],
          },
        ]}
      >
        <Logo size={92} showWordmark={false} />
        <AppText variant="display" color={colors.text} style={styles.title}>
          Derma<AppText variant="display" color={colors.accent}>Swine</AppText> AI
        </AppText>
        <AppText variant="supporting" color={colors.textMuted} style={styles.subtitle}>
          Swine skin health screening
        </AppText>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    marginTop: 18,
  },
  subtitle: {
    marginTop: 6,
  },
});
