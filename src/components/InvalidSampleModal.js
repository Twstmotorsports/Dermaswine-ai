import React, { useMemo } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button } from './ui';
import { radius, spacing } from '../theme';
import { useAppTheme } from '../services/themeMode';

const CHECKLIST = [
  {
    icon: 'paw-outline',
    text: 'Frame the pig’s skin clearly — avoid people, walls, floors, or other animals.',
  },
  {
    icon: 'sunny-outline',
    text: 'Use bright, even daylight and avoid motion blur or heavy shadows.',
  },
  {
    icon: 'scan-outline',
    text: 'Hold the camera 15–30 cm from the skin area so lesions or coat texture are sharp.',
  },
];

export default function InvalidSampleModal({
  visible,
  imageUri = '',
  reason = 'The AI could not confidently identify a skin condition in this photo.',
  retakeInstructions = '',
  onTryAnother,
  onOpenCamera,
  onClose,
}) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.card}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.topRow}>
              <View style={styles.badge}>
                <Ionicons name="ban-outline" size={14} color={colors.danger} />
                <AppText variant="caption" color={colors.danger} style={styles.badgeText}>
                  Screening incomplete
                </AppText>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={10}
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}
                accessibilityLabel="Dismiss modal"
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>

            {imageUri ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: imageUri }} style={styles.previewImg} resizeMode="cover" />
              </View>
            ) : (
              <View style={styles.iconCircle}>
                <Ionicons name="alert-circle-outline" size={34} color={colors.danger} />
              </View>
            )}

            <AppText variant="body" color={colors.textSecondary} style={styles.reason}>
              {reason}
            </AppText>

            <View style={styles.noGradeBanner}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.warning} />
              <AppText variant="caption" color={colors.warningText} style={styles.noGradeText}>
                This screening was not saved to History.
              </AppText>
            </View>

            <View style={styles.checklistBox}>
              <AppText variant="label" color={colors.text} style={styles.checklistHeading}>
                Tips for your next photo
              </AppText>
              {retakeInstructions ? (
                <AppText variant="caption" color={colors.text} style={styles.checkText}>
                  {retakeInstructions}
                </AppText>
              ) : null}
              {CHECKLIST.map((item) => (
                <View key={item.icon} style={styles.checkRow}>
                  <View style={styles.checkIconWrap}>
                    <Ionicons name={item.icon} size={15} color={colors.primary} />
                  </View>
                  <AppText variant="caption" color={colors.textSecondary} style={styles.checkText}>
                    {item.text}
                  </AppText>
                </View>
              ))}
            </View>

            <View style={styles.actions}>
              {onTryAnother ? (
                <Button
                  label="Choose Another Photo"
                  icon="images-outline"
                  onPress={onTryAnother}
                />
              ) : null}
              {onOpenCamera ? (
                <Button
                  label="Scan with Camera"
                  variant="secondary"
                  icon="camera-outline"
                  onPress={onOpenCamera}
                />
              ) : null}
              <Button label="Dismiss" variant="ghost" onPress={onClose} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.lg,
    },
    card: {
      width: '100%',
      maxWidth: 420,
      maxHeight: '88%',
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    scrollContent: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.dangerBg,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
    },
    badgeText: {
      fontWeight: '700',
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewWrap: {
      width: '100%',
      height: 156,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surfaceSubtle,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.dangerBg,
    },
    previewImg: {
      ...StyleSheet.absoluteFillObject,
      width: '100%',
      height: '100%',
    },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: radius.pill,
      backgroundColor: colors.dangerBg,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      marginTop: spacing.xs,
    },
    reason: {
      lineHeight: 21,
    },
    noGradeBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      backgroundColor: colors.warningBg,
      borderRadius: radius.md,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(251,191,36,0.3)' : 'rgba(217,119,6,0.22)',
    },
    noGradeText: {
      flex: 1,
      lineHeight: 18,
    },
    checklistBox: {
      backgroundColor: colors.surfaceSubtle,
      borderRadius: radius.lg,
      padding: spacing.md,
      gap: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
    },
    checklistHeading: {
      fontWeight: '700',
    },
    checkRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    checkIconWrap: {
      width: 24,
      height: 24,
      borderRadius: radius.pill,
      backgroundColor: colors.light,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    checkText: {
      flex: 1,
      lineHeight: 18,
    },
    actions: {
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
  });
