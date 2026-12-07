import React, { useMemo } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button } from './ui';
import { radius, spacing } from '../theme';
import { useAppTheme } from '../services/themeMode';

export default function UnsupportedConditionModal({
  visible,
  imageUri = '',
  reason = 'This photo appears to differ from the four skin conditions DermaSwine AI is trained to recognize.',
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
                <Ionicons name="alert-circle-outline" size={14} color={colors.warning} />
                <AppText variant="caption" color={colors.warning} style={styles.badgeText}>
                  Possible unsupported condition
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

            <AppText variant="cardTitle">Out-of-scope skin condition possible</AppText>
            <AppText variant="body" color={colors.textSecondary} style={styles.reason}>
              {reason} DermaSwine AI only screens for Exudative Epidermitis, Sarcoptic Mange, Swine Pox, and Healthy skin. Please consult a licensed veterinarian.
            </AppText>

            <View style={styles.actions}>
              {onTryAnother ? (
                <Button label="Choose Another Photo" icon="images-outline" onPress={onTryAnother} />
              ) : null}
              <Button label="Dismiss" variant="ghost" onPress={onClose} />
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
    reason: { lineHeight: 20 },
    actions: { gap: spacing.sm, marginTop: spacing.xs },
  });
