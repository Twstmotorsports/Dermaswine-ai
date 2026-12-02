import React, { useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  Image,
  Pressable,
  Share,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Accordion,
  AppText,
  Button,
  Card,
  ConditionThumb,
  ConfidenceMeter,
  EmptyState,
  ScreenContainer,
  ScreenHeader,
  SectionHeader,
  StatusChip,
} from '../../components/ui';
import { getRecommendations } from '../../services/YOLOService';
import { useScreeningImageUri } from '../../services/screeningImages';
import { useAppTheme } from '../../services/themeMode';
import {
  radius,
  severityColor,
  severityLabel,
} from '../../theme';
import { showNotice } from '../../utils/dialog';

const SECTIONS = [
  { key: 'summary', title: 'Overview', icon: 'document-text-outline', defaultOpen: true },
  { key: 'treatment', title: 'Treatment', icon: 'medkit-outline', defaultOpen: true },
  { key: 'management', title: 'Management', icon: 'construct-outline', defaultOpen: false },
  { key: 'biosecurity', title: 'Biosecurity', icon: 'shield-checkmark-outline', defaultOpen: false },
];

export default function Results() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const {
    imageUri,
    annotatedImageUrl,
    disease,
    confidence,
    alternatives,
    farmName,
    pigId,
    screeningId,
    notes,
    box,
  } = useLocalSearchParams();

  const [annotatedImageFailed, setAnnotatedImageFailed] = useState(false);
  const [failedOriginal, setFailedOriginal] = useState('');
  const [imageMode, setImageMode] = useState('annotated');
  const resolvedOriginal = useScreeningImageUri(imageUri ? String(imageUri) : '');

  const parsedBox = useMemo(() => {
    if (!box) return null;
    try {
      const val = JSON.parse(String(box));
      return Array.isArray(val) && val.length === 4 ? val : null;
    } catch {
      return null;
    }
  }, [box]);

  const parsedAlternatives = useMemo(() => {
    if (!alternatives) return [];
    try {
      const value = JSON.parse(String(alternatives));
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }, [alternatives]);

  const goHome = () => {
    if (router.canDismiss()) {
      router.dismissAll();
    } else {
      router.replace('/');
    }
  };

  const screenAnother = () => {
    router.replace('/detect');
  };

  if (!disease) {
    return (
      <ScreenContainer
        scroll={false}
        header={<ScreenHeader title="Screening Result" />}
        contentStyle={styles.emptyWrap}
      >
        <EmptyState
          icon="scan-outline"
          title="No screening data"
          description="Start a new screening from the Scan button or open a saved record from History."
          actionLabel="New Screening"
          onAction={screenAnother}
        />
      </ScreenContainer>
    );
  }

  const info = getRecommendations(String(disease));
  const confidenceValue = Math.min(1, Math.max(0, Number(confidence) || 0));
  const accent = severityColor(info.severity);

  const rawOriginal = resolvedOriginal === failedOriginal ? '' : resolvedOriginal;
  const rawAnnotated =
    annotatedImageUrl && !annotatedImageFailed ? String(annotatedImageUrl) : '';

  const displayImageUri =
    imageMode === 'original' && rawOriginal
      ? rawOriginal
      : rawAnnotated || rawOriginal;

  const canToggleImage = Boolean(
    (rawAnnotated && rawOriginal && rawAnnotated !== rawOriginal) ||
      (displayImageUri && parsedBox)
  );

  const contextItems = [
    farmName ? { icon: 'business-outline', label: String(farmName) } : null,
    pigId ? { icon: 'paw-outline', label: `Pig ${String(pigId)}` } : null,
    screeningId ? { icon: 'barcode-outline', label: String(screeningId) } : null,
  ].filter(Boolean);

  const copyReport = async () => {
    const pct = Math.round(confidenceValue * 100);
    const report = [
      'DermaSwine AI Screening Report',
      [
        screeningId ? String(screeningId) : '',
        farmName ? String(farmName) : '',
        pigId ? `Pig ${String(pigId)}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      `${info.title} (${pct}% preliminary confidence)`,
      notes ? `Field notes: ${String(notes)}` : '',
      `Treatment: ${info.treatment}`,
      `Management: ${info.management}`,
      `Biosecurity: ${info.biosecurity}`,
      'Preliminary screening aid only. Confirm with a licensed veterinarian.',
    ]
      .filter(Boolean)
      .join('\n');

    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.writeText
    ) {
      try {
        await navigator.clipboard.writeText(report);
        showNotice('Report copied', 'Screening summary copied to clipboard.');
        return;
      } catch {
        // Fallback below.
      }
    }

    try {
      await Share.share({
        message: report,
        title: 'DermaSwine AI Screening Report',
      });
    } catch {
      showNotice('Share unavailable', 'Could not share or copy the report.');
    }
  };

  const warningBorder = isDark ? '#543D16' : '#F6E0A6';

  return (
    <ScreenContainer header={<ScreenHeader title="Screening Result" />}>
      {/* Image Stage */}
      <View
        style={[
          styles.imageStage,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor: colors.border,
          },
        ]}
      >
        {displayImageUri ? (
          <Image
            source={{ uri: displayImageUri }}
            style={styles.image}
            resizeMode="cover"
            onError={() => {
              if (rawAnnotated && displayImageUri === rawAnnotated) {
                setAnnotatedImageFailed(true);
              } else {
                setFailedOriginal(displayImageUri);
              }
            }}
          />
        ) : (
          <View style={[styles.image, styles.imageEmpty]}>
            <ConditionThumb diseaseKey={String(disease)} size={88} radius={26} />
            <AppText variant="caption" color={colors.textMuted}>
              Visual pattern reference
            </AppText>
          </View>
        )}

        {Boolean(displayImageUri && parsedBox && imageMode === 'annotated') && (
          <View
            pointerEvents="none"
            style={[
              styles.bbox,
              {
                borderColor: accent,
                left: `${Math.max(0, Math.min(92, parsedBox[0] * 100))}%`,
                top: `${Math.max(0, Math.min(90, parsedBox[1] * 100))}%`,
                width: `${Math.max(8, Math.min(100, parsedBox[2] * 100))}%`,
                height: `${Math.max(8, Math.min(100, parsedBox[3] * 100))}%`,
              },
            ]}
          />
        )}

        {canToggleImage && (
          <View style={styles.toggleWrap}>
            <Pressable
              style={[
                styles.toggleBtn,
                imageMode === 'annotated' && { backgroundColor: colors.white },
              ]}
              onPress={() => setImageMode('annotated')}
            >
              <AppText
                variant="label"
                color={imageMode === 'annotated' ? colors.hero : colors.white}
                style={styles.toggleText}
              >
                Annotated
              </AppText>
            </Pressable>
            <Pressable
              style={[
                styles.toggleBtn,
                imageMode === 'original' && { backgroundColor: colors.white },
              ]}
              onPress={() => setImageMode('original')}
            >
              <AppText
                variant="label"
                color={imageMode === 'original' ? colors.hero : colors.white}
                style={styles.toggleText}
              >
                Original
              </AppText>
            </Pressable>
          </View>
        )}
      </View>

      {/* Clinical Assessment Card */}
      <Card style={styles.assessmentCard} padding={18}>
        <View style={styles.assessmentTop}>
          <View style={styles.chipRow}>
            <StatusChip
              label={severityLabel(info.severity)}
              severity={info.severity}
            />
            {String(screeningId || '').startsWith('DEMO-') ? (
              <StatusChip label="Demo" tone="warning" icon="flask-outline" />
            ) : null}
          </View>
        </View>

        <AppText variant="pageTitle" style={styles.conditionTitle}>
          {info.title}
        </AppText>
        {info.shortName && info.shortName !== info.title ? (
          <AppText variant="caption" color={colors.accent} style={styles.shortName}>
            {info.shortName}
          </AppText>
        ) : null}

        {contextItems.length > 0 && (
          <View style={styles.contextStrip}>
            {contextItems.map((item) => (
              <View
                key={item.label}
                style={[
                  styles.contextChip,
                  {
                    backgroundColor: colors.lightAlt,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Ionicons name={item.icon} size={13} color={colors.primary} />
                <AppText
                  variant="caption"
                  color={colors.primary}
                  numberOfLines={1}
                  style={styles.contextText}
                >
                  {item.label}
                </AppText>
              </View>
            ))}
          </View>
        )}

        {notes ? (
          <AppText variant="caption" color={colors.textMuted} style={styles.notesText}>
            {String(notes)}
          </AppText>
        ) : null}

        <ConfidenceMeter
          label="Model confidence (preliminary)"
          value={confidenceValue}
          color={accent}
          style={styles.meter}
        />

        {parsedAlternatives.length > 0 && (
          <View style={[styles.altBlock, { borderTopColor: colors.border }]}>
            <AppText variant="label" color={colors.textMuted} style={styles.altHeading}>
              Alternative possibilities
            </AppText>
            {parsedAlternatives.map((alt) => {
              const altInfo = getRecommendations(alt.label);
              return (
                <ConfidenceMeter
                  key={alt.label}
                  label={altInfo.title}
                  value={alt.confidence}
                  color={colors.accent}
                  compact
                  style={styles.altMeter}
                />
              );
            })}
          </View>
        )}
      </Card>

      {confidenceValue < 0.5 && (
        <View
          style={[
            styles.disclaimer,
            { backgroundColor: colors.warningBg, borderColor: warningBorder },
          ]}
        >
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={colors.warning}
            style={styles.disclaimerIcon}
          />
          <AppText variant="caption" color={colors.warningText} style={styles.flex1}>
            Low confidence. Retake a sharper, closer photo in good light and consult a veterinarian.
          </AppText>
        </View>
      )}

      {/* Prominent Veterinary Disclaimer before Treatment Guidance */}
      <View
        style={[
          styles.disclaimer,
          { backgroundColor: colors.warningBg, borderColor: warningBorder },
        ]}
      >
        <Ionicons
          name="alert-circle-outline"
          size={18}
          color={colors.warning}
          style={styles.disclaimerIcon}
        />
        <AppText variant="caption" color={colors.warningText} style={styles.flex1}>
          DermaSwine AI provides AI-assisted screening only. Model confidence is
          not a diagnosis — confirm findings with a licensed veterinarian before
          applying any treatment.
        </AppText>
      </View>

      {/* Expandable Recommendations */}
      <SectionHeader title="Guidance & Next Steps" style={styles.sectionHeader} />

      <View style={styles.accordionList}>
        {SECTIONS.map((section) => (
          <Accordion
            key={section.key}
            title={section.title}
            icon={section.icon}
            defaultOpen={section.defaultOpen}
          >
            <AppText variant="body" color={colors.textSecondary}>
              {info[section.key]}
            </AppText>
          </Accordion>
        ))}
      </View>

      {/* Primary Actions */}
      <View style={styles.actions}>
        <Button
          label="Screen Another"
          icon="scan-outline"
          onPress={screenAnother}
        />
        <Button
          label="Share / Copy Report"
          icon="share-outline"
          variant="secondary"
          onPress={copyReport}
        />
        <Button
          label="Back to Home"
          variant="outline"
          onPress={goHome}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  imageStage: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
  },
  image: {
    width: '100%',
    height: 256,
  },
  imageEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bbox: {
    position: 'absolute',
    borderWidth: 2.5,
    borderRadius: 10,
  },
  toggleWrap: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    backgroundColor: 'rgba(42, 27, 18, 0.82)',
    borderRadius: radius.pill,
    padding: 3,
  },
  toggleBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  toggleText: {
    fontSize: 11.5,
  },
  assessmentCard: {
    marginTop: 14,
  },
  assessmentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  conditionTitle: {
    marginTop: 10,
  },
  shortName: {
    marginTop: 2,
  },
  contextStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  contextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
  },
  contextText: {
    maxWidth: 150,
  },
  notesText: {
    marginTop: 10,
  },
  meter: {
    marginTop: 16,
  },
  altBlock: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  altHeading: {
    marginBottom: 4,
  },
  altMeter: {
    marginTop: 10,
  },
  disclaimer: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 13,
  },
  disclaimerIcon: {
    marginTop: 1,
  },
  sectionHeader: {
    marginTop: 22,
  },
  accordionList: {
    gap: 10,
  },
  actions: {
    marginTop: 22,
    gap: 10,
  },
});
