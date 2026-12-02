import React, { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button } from './ui';
import {
  TOUR_STEPS,
  endTour,
  subscribeToTour,
} from '../services/tourService';
import { useAppTheme } from '../services/themeMode';
import { shadow } from '../theme';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const SLOT_LEFT_PCT = ['10%', '30%', '50%', '70%', '90%'];

export default function TourOverlay() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [visible, setVisible] = useState(false);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);

  const [backdropAnim] = useState(() => new Animated.Value(0));
  const [stepAnim] = useState(() => new Animated.Value(1));
  const [bounceAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    return subscribeToTour((active) => {
      setVisible(active);
      if (active) {
        setIndex(0);
        setDirection(1);
        const first = TOUR_STEPS[0];
        if (first?.route) {
          router.navigate(first.route);
        }
      }
    });
  }, [router]);

  useEffect(() => {
    if (!visible) return;
    backdropAnim.setValue(0);
    Animated.timing(backdropAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    const bounceLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceAnim, {
          toValue: 6,
          duration: 650,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(bounceAnim, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    bounceLoop.start();
    return () => bounceLoop.stop();
  }, [visible, backdropAnim, bounceAnim]);

  useEffect(() => {
    if (!visible) return;
    stepAnim.setValue(0);
    Animated.spring(stepAnim, {
      toValue: 1,
      tension: 110,
      friction: 13,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [visible, index, stepAnim]);

  const goTo = useCallback(
    (nextIdx) => {
      if (nextIdx < 0) return;
      if (nextIdx >= TOUR_STEPS.length) {
        endTour();
        router.navigate('/detect');
        return;
      }
      setDirection(nextIdx >= index ? 1 : -1);
      setIndex(nextIdx);
      const target = TOUR_STEPS[nextIdx];
      if (target?.route) {
        router.navigate(target.route);
      }
    },
    [index, router]
  );

  // Keyboard shortcuts on Web (Escape, Left, Right)
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') endTour();
      if (e.key === 'ArrowRight') goTo(index + 1);
      if (e.key === 'ArrowLeft') goTo(index - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, index, goTo]);

  if (!visible) return null;

  const step = TOUR_STEPS[index] || TOUR_STEPS[0];
  const isLast = index === TOUR_STEPS.length - 1;
  const isCentered = step.position === 'center';
  const hasPointer = typeof step.pointerSlot === 'number';

  const slideX = stepAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [direction * 18, 0],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={endTour}
    >
      <Animated.View
        style={[
          styles.backdrop,
          isCentered ? styles.backdropCenter : styles.backdropBottom,
          { opacity: backdropAnim },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={endTour}
          accessibilityLabel="Close tour"
        />

        <View style={styles.cardWrap}>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Interactive Progress Bars (tap any segment to jump) */}
            <View style={styles.dots}>
              {TOUR_STEPS.map((s, k) => (
                <Pressable
                  key={s.title}
                  onPress={() => goTo(k)}
                  hitSlop={6}
                  style={styles.dotHit}
                  accessibilityRole="button"
                  accessibilityLabel={`Go to step ${k + 1}: ${s.title}`}
                >
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor:
                          k === index
                            ? colors.accent
                            : k < index
                              ? colors.primary
                              : colors.border,
                        opacity: k < index ? 0.55 : 1,
                      },
                    ]}
                  />
                </Pressable>
              ))}
            </View>

            {/* Animated Step Content */}
            <Animated.View
              style={{
                opacity: stepAnim,
                transform: [{ translateX: slideX }],
              }}
            >
              <View style={styles.metaRow}>
                <View style={[styles.iconBadge, { backgroundColor: colors.light }]}>
                  <Ionicons
                    name={step.icon || 'compass-outline'}
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.badgeTextWrap}>
                  <AppText variant="caption" color={colors.accent} style={styles.badgeLabel}>
                    {step.badge}
                  </AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    Step {index + 1} of {TOUR_STEPS.length}
                  </AppText>
                </View>
                <Pressable
                  onPress={endTour}
                  hitSlop={8}
                  style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}
                  accessibilityRole="button"
                  accessibilityLabel="Close tour"
                >
                  <Ionicons name="close" size={16} color={colors.textMuted} />
                </Pressable>
              </View>

              <AppText variant="sectionTitle" style={styles.title}>
                {step.title}
              </AppText>
              <AppText variant="supporting" color={colors.textMuted} style={styles.body}>
                {step.body}
              </AppText>
            </Animated.View>

            {/* Navigation Footer */}
            <View style={styles.row}>
              {!isLast ? (
                <Pressable onPress={endTour} hitSlop={8} style={styles.skipBtn}>
                  <AppText variant="label" color={colors.textMuted}>
                    Skip
                  </AppText>
                </Pressable>
              ) : null}
              <View style={styles.spacer} />
              {index > 0 ? (
                <Button
                  label="Back"
                  variant="secondary"
                  size="md"
                  onPress={() => goTo(index - 1)}
                  style={styles.navBtn}
                />
              ) : null}
              <Button
                label={isLast ? 'Start Screening' : index === 0 ? "Let's go" : 'Next'}
                iconRight={isLast ? undefined : 'arrow-forward'}
                size="md"
                onPress={() => goTo(index + 1)}
                style={styles.navBtn}
              />
            </View>
          </View>

          {/* Animated Bouncing Pointer Arrow to Highlighted Bottom Tab */}
          {hasPointer && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pointerWrap,
                {
                  left: SLOT_LEFT_PCT[step.pointerSlot],
                  transform: [{ translateX: -14 }, { translateY: bounceAnim }],
                },
              ]}
            >
              <View
                style={[
                  styles.pointerPill,
                  { backgroundColor: colors.primary, borderColor: colors.surface },
                ]}
              >
                <Ionicons name="arrow-down" size={15} color="#FFFFFF" />
              </View>
            </Animated.View>
          )}
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 12, 7, 0.48)',
    paddingHorizontal: 16,
  },
  backdropCenter: {
    justifyContent: 'center',
  },
  backdropBottom: {
    justifyContent: 'flex-end',
    paddingBottom: 92,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 374,
    alignSelf: 'center',
    position: 'relative',
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    ...shadow.elevated,
  },
  dots: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 14,
  },
  dotHit: {
    flex: 1,
    paddingVertical: 4,
  },
  dot: {
    height: 4,
    borderRadius: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTextWrap: {
    flex: 1,
  },
  badgeLabel: {
    fontSize: 11.5,
    fontFamily: 'Satoshi-Bold',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginBottom: 4,
  },
  body: {
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
  },
  skipBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  spacer: {
    flex: 1,
  },
  navBtn: {
    minWidth: 88,
    paddingHorizontal: 16,
  },
  pointerWrap: {
    position: 'absolute',
    bottom: -18,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointerPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
});
