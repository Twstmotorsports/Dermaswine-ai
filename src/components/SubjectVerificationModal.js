import React, { useMemo } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button } from './ui';
import { radius, spacing } from '../theme';
import { useAppTheme } from '../services/themeMode';

export default function SubjectVerificationModal({
  visible,
  imageUri = '',
  reason = 'We could not automatically confirm whether this close-up photo shows a pig.',
  onConfirmPig,
  onTryAnother,
  onClose,
}) {
  const { colors } = useAppTheme();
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
          <ScrollView showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={styles.scrollContent}>
            <View style={styles.topRow}>
              <View style={styles.badge}>
                <Ionicons name="help-circle-outline" size={14} color={colors.warning} />
                <AppText variant="caption" color={colors.warning} style={styles.badgeText}>
                  Unable to Verify Sample
                </AppText>
              </View>
              <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn} accessibilityLabel="Dismiss">
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>

            {imageUri ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: imageUri }} style={styles.previewImg} resizeMode="cover" />
              </View>
            ) : null}

            <AppText variant="cardTitle" style={styles.heading}>
              Is this a close-up of pig skin?
            </AppText>
            <AppText variant="body" color={colors.textSecondary} style={styles.reason}>
              {reason} Close-up skin photos can be hard to verify automatically. Confirm to continue screening.
            </AppText>

            <View style={styles.actions}>
              <Button label="Yes, Continue Screening" icon="checkmark-circle-outline" onPress={onConfirmPig} />
              <Button label="Choose Another Photo" variant="secondary" icon="images-outline" onPress={onTryAnother} />
              <Button label="Cancel" variant="ghost" onPress={onClose} />
            </View>
          </ScrollView>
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
      maxHeight: '88%',
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    scrollContent: { padding: spacing.lg, gap: spacing.md },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.warningBg,
    },
    badgeText: { fontWeight: '600' },
    closeBtn: { padding: 4 },
    previewWrap: { borderRadius: radius.lg, overflow: 'hidden', height: 180, backgroundColor: colors.surfaceSubtle },
    previewImg: { width: '100%', height: '100%' },
    heading: { marginTop: 2 },
    reason: { lineHeight: 20 },
    actions: { gap: spacing.sm, marginTop: spacing.xs },
  });
