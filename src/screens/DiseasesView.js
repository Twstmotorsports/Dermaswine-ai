import React, { useMemo } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  Button,
  Card,
  ScreenContainer,
  ScreenHeader,
  StatusChip,
} from '../components/ui';
import {
  radius,
  severityLabel,
} from '../theme';
import { useAppTheme } from '../services/themeMode';
import { FEATURED_CONDITIONS } from '../services/YOLOService';
import { DISEASE_REFERENCE_PHOTOS } from '../data/diseaseReferencePhotos';

const VISUAL_HINTS = {
  healthy: {
    blurb: 'Smooth, even skin with no crusts, scabs, or greasy coat.',
    tags: ['Even tone', 'No lesions', 'Routine check'],
  },
  exudative_epidermitis: {
    blurb: 'Greasy brown exudate spreading over skin (Greasy Pig Disease).',
    tags: ['Greasy brown coat', 'Piglets & weaners', 'Bacteria'],
  },
  sarcoptic_mange: {
    blurb: 'Intense itching, rubbing, and thick crusted skin around ears & legs.',
    tags: ['Itching / rubbing', 'Thick crusts', 'Mites'],
  },
  swine_pox: {
    blurb: 'Small red spots turning into raised circular lesions and scabs.',
    tags: ['Red spots', 'Raised scabs', 'Virus'],
  },
};

export default function Diseases({ embedded = false } = {}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <ScreenContainer header={embedded ? null : <ScreenHeader title="Diseases" />}>
      <View style={styles.list}>
        {FEATURED_CONDITIONS.map((condition) => {
          const hint = VISUAL_HINTS[condition.id] || {
            blurb: condition.summary,
            tags: [],
          };

          return (
            <Card
              key={condition.id}
              padding={15}
              onPress={() => router.push(`/disease/${condition.id}`)}
            >
              <View style={styles.cardTop}>
                <Image
                  source={DISEASE_REFERENCE_PHOTOS[condition.id].image}
                  style={styles.photo}
                  resizeMode="cover"
                />
                <View style={styles.titleWrap}>
                  <AppText variant="cardTitle">{condition.title}</AppText>
                  <StatusChip
                    label={severityLabel(condition.severity)}
                    severity={condition.severity}
                    style={styles.chip}
                  />
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSoft} />
              </View>

              <AppText variant="caption" color={colors.textSecondary} style={styles.blurb}>
                {hint.blurb}
              </AppText>

              {hint.tags.length > 0 && (
                <View style={styles.tagRow}>
                  {hint.tags.map((tag) => (
                    <View
                      key={tag}
                      style={[
                        styles.tagPill,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <AppText variant="caption" color={colors.textMuted} style={styles.tagText}>
                        {tag}
                      </AppText>
                    </View>
                  ))}
                </View>
              )}
            </Card>
          );
        })}
      </View>

      <View style={styles.notice}>
        <Ionicons name="information-circle-outline" size={17} color={colors.primary} style={styles.noticeIcon} />
        <AppText variant="caption" color={colors.primary} style={styles.flex1}>
          Reference only. Confirm diagnosis and medication with a licensed veterinarian.
        </AppText>
      </View>

      <Button
        label="New Screening"
        icon="scan-outline"
        onPress={() => router.push('/detect')}
        style={styles.cta}
      />
    </ScreenContainer>
  );
}

const createStyles = (colors) => StyleSheet.create({
  flex1: { flex: 1 },
  list: { gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 68, height: 60, borderRadius: 12, backgroundColor: colors.surfaceSubtle },
  titleWrap: { flex: 1 },
  chip: { marginTop: 5 },
  blurb: { marginTop: 10, lineHeight: 18 },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tagPill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 11,
  },
  notice: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: colors.lightAlt,
    borderRadius: radius.md,
    padding: 13,
  },
  noticeIcon: { marginTop: 1 },
  cta: { marginTop: 16 },
});
