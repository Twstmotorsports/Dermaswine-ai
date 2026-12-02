import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  Button,
  Card,
  ScreenContainer,
  ScreenHeader,
  SectionHeader,
} from '../../components/ui';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

const PIPELINE = [
  {
    icon: 'shield-checkmark-outline',
    title: 'Consent & Capture',
    body: 'You review and accept the consent notice. The live camera auto-scans frames or you upload an existing photo for analysis.',
  },
  {
    icon: 'options-outline',
    title: 'Preprocessing',
    body: 'The image is prepared for the YOLOv8 detector so the model sees consistent input.',
  },
  {
    icon: 'hardware-chip-outline',
    title: 'YOLOv8 Inference',
    body: 'The model screens for Healthy skin, Exudative Epidermitis, Sarcoptic Mange, and Swine Pox.',
  },
  {
    icon: 'stats-chart-outline',
    title: 'Classification Output',
    body: 'You get the predicted disease/class, confidence score, alternatives, and the annotated image when available.',
  },
  {
    icon: 'medkit-outline',
    title: 'Guidance, Records & Analytics',
    body: 'Results include treatment, management, and biosecurity guidance. Saved screenings store IDs, images, dates, farm/pig context, and status, and feed the analytics dashboard.',
  },
];

const METRICS = [
  { label: 'Accuracy', icon: 'checkmark-done-outline' },
  { label: 'Precision', icon: 'locate-outline' },
  { label: 'Recall', icon: 'repeat-outline' },
  { label: 'F1-score', icon: 'analytics-outline' },
  { label: 'mAP', icon: 'trending-up-outline' },
];

export default function HowItWorks() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <ScreenContainer header={<ScreenHeader title="How It Works" />}>
      <AppText variant="supporting" color={colors.textMuted} style={styles.intro}>
        DermaSwine AI connects YOLOv8 skin screening with farm records so pig
        health status and herd trends stay up to date.
      </AppText>

      <Card padding={16} style={styles.timelineCard}>
        {PIPELINE.map((step, index) => (
          <View
            key={step.title}
            style={[styles.stepRow, index < PIPELINE.length - 1 && styles.stepRowGap]}
          >
            <View style={styles.stepRail}>
              <View style={styles.stepIcon}>
                <Ionicons name={step.icon} size={17} color={colors.primary} />
              </View>
              {index < PIPELINE.length - 1 && <View style={styles.stepLine} />}
            </View>
            <View style={styles.stepBody}>
              <AppText variant="cardTitle">
                {index + 1}. {step.title}
              </AppText>
              <AppText variant="supporting" color={colors.textMuted} style={styles.stepText}>
                {step.body}
              </AppText>
            </View>
          </View>
        ))}
      </Card>

      <SectionHeader title="Model & Evaluation" style={styles.sectionHeader} />
      <Card padding={16}>
        <AppText variant="supporting" color={colors.textSecondary}>
          The detector is trained on healthy swine skin and three disease
          classes. To avoid data leakage, split training/testing data by
          individual pig or farm and remove duplicate or near-duplicate images
          across splits.
        </AppText>

        <View style={styles.metricsWrap}>
          {METRICS.map((metric) => (
            <View key={metric.label} style={styles.metricChip}>
              <Ionicons name={metric.icon} size={14} color={colors.primary} />
              <AppText variant="label" color={colors.primary}>
                {metric.label}
              </AppText>
            </View>
          ))}
        </View>
      </Card>

      <Card padding={16} style={styles.classesCard}>
        <View style={styles.cardTitleRow}>
          <Ionicons name="layers-outline" size={18} color={colors.primary} />
          <AppText variant="cardTitle">Screened Classes</AppText>
        </View>
        <AppText variant="supporting" color={colors.textMuted} style={styles.cardBody}>
          4 classes: Healthy Skin, Exudative Epidermitis (Greasy Pig Disease),
          Sarcoptic Mange (Scabies), and Swine Pox.
        </AppText>
      </Card>

      <View style={styles.notice}>
        <Ionicons name="alert-circle-outline" size={17} color={colors.warning} style={styles.noticeIcon} />
        <AppText variant="caption" color={colors.warningText} style={styles.flex1}>
          DermaSwine AI supports — but never replaces — veterinary judgment.
          Preliminary classifications should be confirmed in the field.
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
  intro: { marginBottom: 16 },
  timelineCard: {},
  stepRow: { flexDirection: 'row' },
  stepRowGap: { paddingBottom: 16 },
  stepRail: { alignItems: 'center', width: 38 },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm + 2,
    backgroundColor: colors.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.border,
    marginTop: 6,
  },
  stepBody: { flex: 1, marginLeft: 12 },
  stepText: { marginTop: 4 },
  sectionHeader: { marginTop: 24 },
  metricsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.light,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  classesCard: { marginTop: 12 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardBody: { marginTop: 8 },
  notice: {
    marginTop: 16,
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
