import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button } from '../../components/ui';
import { useAppTheme } from '../../services/themeMode';
import { markOnboardingDone } from '../../services/tourService';
import { radius, shadow } from '../../theme';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const SLIDES = [
  {
    icon: 'paw-outline',
    title: 'Scan skin in seconds',
    body: 'Take or upload a close-up of swine skin. Get a preliminary result right away.',
    chips: ['Mange', 'Pox'],
  },
  {
    icon: 'shield-checkmark-outline',
    title: 'Know the condition',
    body: 'See what it may be, how serious it looks, and what to do next.',
    chips: ['87% match', 'Ask a vet'],
  },
  {
    icon: 'bar-chart-outline',
    title: 'Track every pig',
    body: 'Keep farm and pig records. Watch health trends across your herd.',
    chips: ['P-014', 'Healthy'],
  },
];

export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { colors } = useAppTheme();
  const [step, setStep] = useState(0);

  const [spinAnim] = useState(() => new Animated.Value(0));
  const [float1] = useState(() => new Animated.Value(0));
  const [float2] = useState(() => new Animated.Value(0));
  const [slideAnim] = useState(() => new Animated.Value(0));

  const isCompact = width < 360 || height < 680;
  const circleSize = isCompact ? 152 : 204;
  const ringSize = circleSize + 40;
  const iconSize = isCompact ? 62 : 84;

  useEffect(() => {
    let active = true;
    let spinLoop = null;
    let bob1 = null;
    let bob2 = null;

    const startLoops = async () => {
      let reduceMotion = false;
      try {
        reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      } catch {
        reduceMotion = false;
      }
      if (!active || reduceMotion) return;

      spinLoop = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 24000,
          easing: Easing.linear,
          useNativeDriver: USE_NATIVE_DRIVER,
        })
      );
      bob1 = Animated.loop(
        Animated.sequence([
          Animated.timing(float1, {
            toValue: -8,
            duration: 1900,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(float1, {
            toValue: 0,
            duration: 1900,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ])
      );
      bob2 = Animated.loop(
        Animated.sequence([
          Animated.timing(float2, {
            toValue: 8,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(float2, {
            toValue: 0,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ])
      );

      spinLoop.start();
      bob1.start();
      bob2.start();
    };

    void startLoops();
    return () => {
      active = false;
      spinLoop?.stop();
      bob1?.stop();
      bob2?.stop();
    };
  }, [float1, float2, spinAnim]);

  useEffect(() => {
    slideAnim.setValue(0);
    Animated.timing(slideAnim, {
      toValue: 1,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [step, slideAnim]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const rise = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [16, 0],
  });

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;
  const topPad = Math.max(insets.top, Platform.OS === 'ios' ? 44 : 16);
  const bottomPad = Math.max(insets.bottom, Platform.OS === 'ios' ? 24 : 16);

  const finish = async () => {
    await markOnboardingDone();
    router.replace('/Auth');
  };

  const next = () => {
    if (isLast) {
      finish();
    } else {
      setStep((s) => s + 1);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: topPad,
          paddingBottom: bottomPad,
          paddingHorizontal: isCompact ? 18 : 24,
        },
      ]}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      {/* Top Skip Row */}
      <View style={styles.topRow}>
        {!isLast ? (
          <Pressable onPress={finish} hitSlop={8} style={styles.skipBtn}>
            <AppText variant="bodyStrong" color={colors.textMuted}>
              Skip
            </AppText>
          </Pressable>
        ) : (
          <View style={styles.skipPlaceholder} />
        )}
      </View>

      {/* Center Art Circle with Rotating Dashed Ring & Floating Pills */}
      <Animated.View
        style={[
          styles.artWrap,
          {
            minHeight: ringSize + 24,
            opacity: slideAnim,
            transform: [{ translateY: rise }],
          },
        ]}
      >
        <Animated.View
          style={[
            styles.dashedRing,
            {
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              borderColor: colors.accent,
              transform: [{ rotate: spin }],
            },
          ]}
        />
        <View
          style={[
            styles.circle,
            {
              width: circleSize,
              height: circleSize,
              borderRadius: circleSize / 2,
              backgroundColor: colors.light,
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons name={slide.icon} size={iconSize} color={colors.primary} />
        </View>
        <Animated.View
          style={[
            styles.floatPill,
            styles.floatTopLeft,
            isCompact && styles.floatCompactLeft,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              transform: [{ translateY: float1 }],
            },
          ]}
        >
          <AppText variant="label" color={colors.text}>
            {slide.chips[0]}
          </AppText>
        </Animated.View>
        <Animated.View
          style={[
            styles.floatPill,
            styles.floatBottomRight,
            isCompact && styles.floatCompactRight,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              transform: [{ translateY: float2 }],
            },
          ]}
        >
          <AppText variant="label" color={colors.text}>
            {slide.chips[1]}
          </AppText>
        </Animated.View>
      </Animated.View>

      <View>
        {/* Copy */}
        <Animated.View
          style={[
            styles.copyWrap,
            { opacity: slideAnim, transform: [{ translateY: rise }] },
          ]}
        >
          <AppText
            variant={isCompact ? 'pageTitle' : 'display'}
            align="center"
          >
            {slide.title}
          </AppText>
          <AppText
            variant="supporting"
            color={colors.textMuted}
            align="center"
            style={styles.body}
          >
            {slide.body}
          </AppText>
        </Animated.View>

        {/* Indicator Dots */}
        <View style={[styles.dotsRow, isCompact && styles.dotsCompact]}>
          {SLIDES.map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                idx === step
                  ? [styles.dotActive, { backgroundColor: colors.primary }]
                  : { backgroundColor: colors.border },
              ]}
            />
          ))}
        </View>

        {/* Primary Action */}
        <Button
          label={isLast ? 'Get started' : 'Next'}
          onPress={next}
          style={styles.cta}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    height: 38,
    alignItems: 'center',
  },
  skipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  skipPlaceholder: {
    height: 32,
  },
  artWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  dashedRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    opacity: 0.45,
  },
  circle: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.elevated,
  },
  floatPill: {
    position: 'absolute',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    ...shadow.card,
  },
  floatTopLeft: {
    left: 12,
    top: '20%',
  },
  floatBottomRight: {
    right: 12,
    bottom: '20%',
  },
  floatCompactLeft: {
    left: 4,
    top: '14%',
  },
  floatCompactRight: {
    right: 4,
    bottom: '14%',
  },
  copyWrap: {
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  body: {
    marginTop: 8,
    maxWidth: 300,
    lineHeight: 20,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 7,
    marginVertical: 18,
  },
  dotsCompact: {
    marginVertical: 12,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 28,
  },
  cta: {
    marginBottom: 4,
  },
});
