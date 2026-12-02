import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../services/themeMode';
import { radius, shadow } from '../theme';
import {
  registerDialogListener,
  registerToastListener,
} from '../utils/dialog';
import { AppText, Button } from './ui';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export default function AppDialogHost() {
  const { colors } = useAppTheme();
  const [dialog, setDialog] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const [scaleAnim] = useState(() => new Animated.Value(0.9));
  const [opacityAnim] = useState(() => new Animated.Value(0));
  const [spinAnim] = useState(() => new Animated.Value(0));
  const [toastAnim] = useState(() => new Animated.Value(0));
  const toastTimer = useRef(null);

  useEffect(() => {
    const unsubDialog = registerDialogListener((next) => {
      setDialog(next);
    });
    const unsubToast = registerToastListener((msg) => {
      if (!msg) return;
      setToastMsg(msg);
      clearTimeout(toastTimer.current);
      Animated.spring(toastAnim, {
        toValue: 1,
        useNativeDriver: USE_NATIVE_DRIVER,
        tension: 120,
        friction: 14,
      }).start();
      toastTimer.current = setTimeout(() => {
        Animated.timing(toastAnim, {
          toValue: 0,
          duration: 220,
          useNativeDriver: USE_NATIVE_DRIVER,
        }).start(() => setToastMsg(''));
      }, 2200);
    });

    return () => {
      unsubDialog();
      unsubToast();
      clearTimeout(toastTimer.current);
    };
  }, [toastAnim]);

  useEffect(() => {
    if (!dialog) return;
    scaleAnim.setValue(0.88);
    opacityAnim.setValue(0);

    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 90,
        friction: 10,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();

    let active = true;
    let spinLoop = null;
    if (dialog.kind === 'welcome') {
      spinAnim.setValue(0);
      void AccessibilityInfo.isReduceMotionEnabled()
        .catch(() => false)
        .then((reduce) => {
          if (!active || reduce) return;
          spinLoop = Animated.loop(
            Animated.timing(spinAnim, {
              toValue: 1,
              duration: 20000,
              easing: Easing.linear,
              useNativeDriver: USE_NATIVE_DRIVER,
            })
          );
          spinLoop.start();
        });
    }

    return () => {
      active = false;
      spinLoop?.stop();
    };
  }, [dialog, opacityAnim, scaleAnim, spinAnim]);

  const close = () => {
    Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.94,
        duration: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(() => setDialog(null));
  };

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const tonePalette = (tone) => {
    if (tone === 'bad') return { bg: colors.dangerBg, fg: colors.danger };
    if (tone === 'warn') return { bg: colors.warningBg, fg: colors.warning };
    return { bg: colors.healthyBg, fg: colors.healthy };
  };

  return (
    <>
      <Modal
        visible={Boolean(dialog)}
        transparent
        animationType="none"
        onRequestClose={close}
      >
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
          {dialog && (
            <Animated.View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: opacityAnim,
                  transform: [{ scale: scaleAnim }],
                },
              ]}
            >
              <ScrollView
                style={styles.cardScroll}
                contentContainerStyle={styles.cardScrollContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
              >
              {dialog.kind === 'welcome' ? (
                <>
                  <View style={styles.welcomeArt}>
                    <Animated.View
                      style={[
                        styles.welcomeRing,
                        {
                          borderColor: colors.accent,
                          transform: [{ rotate: spin }],
                        },
                      ]}
                    />
                    <LinearGradient
                      colors={['#8F5A36', '#4A2C1A', '#2E1A0F']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.welcomeBadge}
                    >
                      <Ionicons name="paw" size={38} color="#FFFFFF" />
                    </LinearGradient>
                  </View>

                  <AppText variant="pageTitle" align="center" style={styles.welcomeTitle}>
                    Hello, {dialog.name}!
                  </AppText>
                  <AppText
                    variant="supporting"
                    color={colors.textMuted}
                    align="center"
                    style={styles.welcomeBody}
                  >
                    Welcome to DermaSwine AI. Screen swine skin in seconds and track every pig.
                  </AppText>

                  <View style={styles.welcomeChips}>
                    {['Scan', 'Track', 'Learn'].map((tag) => (
                      <View
                        key={tag}
                        style={[styles.welcomeChip, { backgroundColor: colors.light }]}
                      >
                        <AppText variant="label" color={colors.accent}>
                          {tag}
                        </AppText>
                      </View>
                    ))}
                  </View>

                  <Button
                    label="Tour me around"
                    icon="compass-outline"
                    onPress={() => {
                      const cb = dialog.onTour;
                      setDialog(null);
                      setTimeout(() => cb?.(), 180);
                    }}
                    style={styles.fullBtn}
                  />
                  <Button
                    label="Start Screening"
                    variant="secondary"
                    onPress={() => {
                      const cb = dialog.onScreen;
                      setDialog(null);
                      setTimeout(() => cb?.(), 120);
                    }}
                    style={styles.fullBtnSm}
                  />
                  <Pressable onPress={close} hitSlop={8} style={styles.laterBtn}>
                    <AppText variant="label" color={colors.textMuted}>
                      Maybe later
                    </AppText>
                  </Pressable>
                </>
              ) : (
                <>
                  {(() => {
                    const pal = tonePalette(dialog.tone);
                    return (
                      <View style={[styles.iconBadge, { backgroundColor: pal.bg }]}>
                        <Ionicons name={dialog.icon} size={28} color={pal.fg} />
                      </View>
                    );
                  })()}
                  <AppText variant="sectionTitle" align="center">
                    {dialog.title}
                  </AppText>
                  {dialog.message ? (
                    <AppText
                      variant="supporting"
                      color={colors.textMuted}
                      align="center"
                      style={styles.msg}
                    >
                      {dialog.message}
                    </AppText>
                  ) : null}

                  {dialog.kind === 'confirm' ? (
                    <View style={styles.btnRow}>
                      <Button
                        label={dialog.cancelText}
                        variant="secondary"
                        size="md"
                        onPress={close}
                        style={styles.flex1}
                      />
                      <Button
                        label={dialog.confirmText}
                        variant={dialog.destructive ? 'danger' : 'primary'}
                        size="md"
                        onPress={() => {
                          const cb = dialog.onConfirm;
                          setDialog(null);
                          void cb?.();
                        }}
                        style={styles.flex1}
                      />
                    </View>
                  ) : (
                    <Button
                      label={dialog.confirmText || 'Got it'}
                      size="md"
                      onPress={close}
                      style={styles.fullBtn}
                    />
                  )}
                </>
              )}
              </ScrollView>
            </Animated.View>
          )}
        </View>
      </Modal>

      {toastMsg ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              backgroundColor: colors.text,
              opacity: toastAnim,
              transform: [
                {
                  translateY: toastAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [18, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <AppText variant="label" color={colors.background} align="center">
            {toastMsg}
          </AppText>
        </Animated.View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(42, 24, 12, 0.54)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 342,
    maxHeight: '86%',
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    ...shadow.elevated,
  },
  cardScroll: {
    width: '100%',
  },
  cardScrollContent: {
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    alignItems: 'center',
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  msg: {
    marginTop: 6,
    lineHeight: 20,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 18,
  },
  flex1: { flex: 1 },
  fullBtn: {
    width: '100%',
    marginTop: 16,
  },
  fullBtnSm: {
    width: '100%',
    marginTop: 8,
  },
  welcomeArt: {
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  welcomeRing: {
    position: 'absolute',
    width: 102,
    height: 102,
    borderRadius: 34,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    opacity: 0.55,
  },
  welcomeBadge: {
    width: 82,
    height: 82,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.elevated,
  },
  welcomeTitle: {
    marginTop: 4,
  },
  welcomeBody: {
    marginTop: 6,
    maxWidth: 260,
    lineHeight: 20,
  },
  welcomeChips: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  welcomeChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  laterBtn: {
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  toast: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 94,
    borderRadius: radius.pill,
    paddingVertical: 12,
    paddingHorizontal: 18,
    zIndex: 999,
    ...shadow.elevated,
  },
});
