import React, { useMemo } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  Button,
  Card,
  ScreenContainer,
  ScreenHeader,
  StatusChip,
} from '../../components/ui';
import { radius, severityLabel } from '../../theme';
import { useAppTheme } from '../../services/themeMode';
import { getRecommendations } from '../../services/YOLOService';
import { DISEASE_REFERENCE_PHOTOS } from '../../data/diseaseReferencePhotos';

const QUICK_FACTS = {
  healthy: {
    cause: 'No disease',
    areas: 'Full body',
    urgency: 'Routine care',
    signs: ['Smooth even skin', 'No redness or scabs', 'Normal appetite'],
  },
  exudative_epidermitis: {
    cause: 'Bacteria (S. hyicus)',
    areas: 'Face, ears, body',
    urgency: 'Consult vet',
    signs: ['Greasy brown film', 'Dark scabs', 'Common in piglets'],
  },
  sarcoptic_mange: {
    cause: 'Burrowing mites',
    areas: 'Ears, flanks, legs',
    urgency: 'Isolate & treat',
    signs: ['Intense scratching', 'Thickened crusts', 'Hair loss'],
  },
  swine_pox: {
    cause: 'Swinepox virus',
    areas: 'Belly, ears, flanks',
    urgency: 'Monitor & vet',
    signs: ['Small red spots', 'Raised circular bumps', 'Dark scabs'],
  },
};

const SECTIONS = [
  { key: 'summary', title: 'Overview', icon: 'document-text-outline', tone: 'primary' },
  { key: 'treatment', title: 'Treatment', icon: 'medkit-outline', tone: 'danger' },
  { key: 'management', title: 'Management', icon: 'construct-outline', tone: 'warning' },
  { key: 'biosecurity', title: 'Biosecurity', icon: 'shield-checkmark-outline', tone: 'healthy' },
];

export default function DiseaseDetail() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { id } = useLocalSearchParams();
  const info = getRecommendations(String(id));
  const facts = QUICK_FACTS[info.id] || QUICK_FACTS.healthy;
  const photo = DISEASE_REFERENCE_PHOTOS[info.id];

  const toneColors = (tone) => {
    if (tone === 'danger') return { bg: colors.dangerBg, fg: colors.danger };
    if (tone === 'warning') return { bg: colors.warningBg, fg: colors.warning };
    if (tone === 'healthy') return { bg: colors.healthyBg, fg: colors.healthy };
    return { bg: colors.light, fg: colors.primary };
  };

  return (
    <ScreenContainer header={<ScreenHeader title={info.shortName || 'Condition'} />}>
      <Card padding={16} style={styles.heroCard}>
        <StatusChip label={severityLabel(info.severity)} severity={info.severity} />
        <AppText variant="pageTitle" style={styles.title}>
          {info.title}
        </AppText>
        {info.shortName && info.shortName !== info.title ? (
          <AppText variant="caption" color={colors.accent} style={styles.subtitle}>
            Also known as {info.shortName}
          </AppText>
        ) : null}

        {photo && (
          <View style={styles.photoBlock}>
            <View style={styles.photoFrame}>
              <Image
                source={photo.image}
                style={styles.referencePhoto}
                resizeMode="contain"
                accessible
                accessibilityLabel={photo.caption}
              />
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {photo.caption}
            </AppText>
            <View style={styles.credits}>
              <Link href={photo.source} asChild>
                <AppText variant="caption" color={colors.accent} style={styles.creditLink}>
                  {photo.credit}
                </AppText>
              </Link>
              {photo.licenseUrl ? (
                <Link href={photo.licenseUrl} asChild>
                  <AppText variant="caption" color={colors.accent} style={styles.creditLink}>
                    {photo.license}
                  </AppText>
                </Link>
              ) : (
                <AppText variant="caption" color={colors.textMuted}>{photo.license}</AppText>
              )}
            </View>
          </View>
        )}

        {/* Quick At-a-Glance Strip */}
        <View style={styles.factsGrid}>
          <View style={[styles.factBox, { backgroundColor: colors.surfaceSubtle }]}>
            <Ionicons name="bug-outline" size={15} color={colors.accent} />
            <AppText variant="caption" color={colors.textMuted} style={styles.factLabel}>
              Cause
            </AppText>
            <AppText variant="label" numberOfLines={1}>
              {facts.cause}
            </AppText>
          </View>
          <View style={[styles.factBox, { backgroundColor: colors.surfaceSubtle }]}>
            <Ionicons name="locate-outline" size={15} color={colors.accent} />
            <AppText variant="caption" color={colors.textMuted} style={styles.factLabel}>
              Check areas
            </AppText>
            <AppText variant="label" numberOfLines={1}>
              {facts.areas}
            </AppText>
          </View>
          <View style={[styles.factBox, { backgroundColor: colors.surfaceSubtle }]}>
            <Ionicons name="pulse-outline" size={15} color={colors.accent} />
            <AppText variant="caption" color={colors.textMuted} style={styles.factLabel}>
              Action
            </AppText>
            <AppText variant="label" numberOfLines={1}>
              {facts.urgency}
            </AppText>
          </View>
        </View>

        {/* Visual Signs Pills */}
        <View style={styles.signsWrap}>
          <AppText variant="caption" color={colors.textMuted} style={styles.signsTitle}>
            What to look for
          </AppText>
          <View style={styles.signsRow}>
            {facts.signs.map((sign) => (
              <View
                key={sign}
                style={[styles.signPill, { backgroundColor: colors.light }]}
              >
                <Ionicons name="eye-outline" size={12} color={colors.accent} />
                <AppText variant="caption" color={colors.primary} style={styles.signText}>
                  {sign}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      </Card>

      {/* Clinical Guidance Sections */}
      <View style={styles.sections}>
        {SECTIONS.map((section) => {
          const pal = toneColors(section.tone);
          return (
            <Card key={section.key} padding={16}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionIcon, { backgroundColor: pal.bg }]}>
                  <Ionicons name={section.icon} size={17} color={pal.fg} />
                </View>
                <AppText variant="cardTitle">{section.title}</AppText>
              </View>
              <AppText variant="body" color={colors.textSecondary} style={styles.sectionBody}>
                {info[section.key]}
              </AppText>
            </Card>
          );
        })}
      </View>

      <View style={styles.notice}>
        <Ionicons name="alert-circle-outline" size={17} color={colors.warning} style={styles.noticeIcon} />
        <AppText variant="caption" color={colors.warningText} style={styles.flex1}>
          Reference guidance only. Confirm the diagnosis and any medication with
          a licensed veterinarian before treatment.
        </AppText>
      </View>

      <Button
        label="Screen for this Condition"
        icon="scan-outline"
        onPress={() => router.push('/detect')}
        style={styles.cta}
      />
    </ScreenContainer>
  );
}

const createStyles = (colors) => StyleSheet.create({
  flex1: { flex: 1 },
  heroCard: { marginTop: 2 },
  photoBlock: { marginTop: 14, gap: 6 },
  photoFrame: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  referencePhoto: { position: 'absolute', width: '100%', height: '100%' },
  credits: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  creditLink: { textDecorationLine: 'underline' },
  title: { marginTop: 6, fontSize: 22, lineHeight: 27 },
  subtitle: { marginTop: 2 },
  factsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
  },
  factBox: {
    flex: 1,
    minWidth: 88,
    borderRadius: radius.md,
    padding: 10,
    gap: 2,
  },
  factLabel: {
    fontSize: 10.5,
    marginTop: 2,
  },
  signsWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  signsTitle: {
    marginBottom: 8,
  },
  signsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  signPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  signText: {
    fontSize: 11.5,
  },
  sections: { marginTop: 14, gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBody: { marginTop: 10 },
  notice: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: colors.warningBg,
    borderRadius: radius.md,
    padding: 13,
  },
  noticeIcon: { marginTop: 1 },
  cta: { marginTop: 18 },
});
