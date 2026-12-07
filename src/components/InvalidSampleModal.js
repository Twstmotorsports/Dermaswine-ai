import React, { useMemo } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button } from './ui';
import { radius, spacing } from '../theme';
import { useAppTheme } from '../services/themeMode';

export default function InvalidSampleModal({
  visible,
  title = 'Invalid Sample',
  tone = 'danger', // 'danger' (red) for invalid samples | 'warning' (amber) for inconclusive
  imageUri = '',
  reason = 'This image does not appear to show a pig. Upload or take a clear photo of a pig.',
  retakeInstructions = '',
  onTryAnother,
  onOpenCamera,
  onClose,
}) {
  const { colors } = useAppTheme();
  const isWarning = tone === 'warning';
  const accent = isWarning ? colors.warning : colors.danger;
  const accentBg = isWarning ? colors.warningBg : colors.dangerBg;
  const styles = useMemo(() => createStyles(colors), [colors]);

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
              <View style={[styles.badge, { backgroundColor: accentBg }]}>
                <Ionicons
                  name={isWarning ? 'alert-circle-outline' : 'ban-outline'}
                  size={14}
                  color={accent}
                />
                <AppText variant="caption" color={accent} style={styles.badgeText}>
                  {title}
                </AppText>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={10}
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>

            {imageUri ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: imageUri }} style={styles.previewImg} resizeMode="cover" />
              </View>
            ) : null}

            <AppText variant="cardTitle">{title}</AppText>
            <AppText variant="body" color={colors.textSecondary} style={styles.reason}>
              {reason}
            </AppText>

            {retakeInstructions ? (
              <AppText variant="caption" color={colors.textMuted}>
                {retakeInstructions}
              </AppText>
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            {onTryAnother ? (
              <Button label="Try Again" icon="images-outline" onPress={onTryAnother} />
            ) : null}
            {onOpenCamera ? (
              <Button
                label="Scan with Camera"
                variant="secondary"
                icon="camera-outline"
                onPress={onOpenCamera}
              />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors) =>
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
      maxHeight: '86%',
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    scrollContent: {
      padding: spacing.lg,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
    },
    badgeText: { fontWeight: '600' },
    closeBtn: { padding: 4 },
    previewWrap: {
      borderRadius: radius.lg,
      overflow: 'hidden',
      height: 168,
      backgroundColor: colors.surfaceSubtle,
    },
    previewImg: { width: '100%', height: '100%' },
    reason: { lineHeight: 20 },
    actions: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
  });
