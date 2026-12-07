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
  StatusChip,
} from '../../components/ui';
import { getRecommendations, normalizeClassLabel } from '../../services/YOLOService';
import { OUTCOME } from '../../services/scanResult';
import { useScreeningImageUri } from '../../services/screeningImages';
import { useDevMode } from '../../services/devMode';
import { useAppTheme } from '../../services/themeMode';
import { radius } from '../../theme';
import { confirmAction, showNotice, showToast } from '../../utils/dialog';

const SECTIONS = [
  { key: 'summary', title: 'Overview' },
  { key: 'treatment', title: 'Treatment' },
  { key: 'management', title: 'Management' },
  { key: 'biosecurity', title: 'Biosecurity' },
];

const parseList = (value) => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
};

const parseObject = (value) => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const fmtScore = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(3) : '—';
};

const POLICY2_DEFAULTS = {
  disease_threshold: 0.2,
  healthy_threshold: 0.85,
  disease_veto: 0.2,
  ambiguity_margin: 0.05,
};

const UNCERTAINTY_TEXT = {
  ambiguous_between_diseases:
    'Two supported conditions scored too similarly for the model to tell them apart.',
  disease_score_below_threshold: 'No supported condition scored high enough to report.',
  no_detections: 'The model could not match anything in this photo to a supported condition.',
  healthy_blocked_by_disease_evidence:
    'Some disease evidence was present, so this photo could not be treated as clear.',
  healthy_score_below_threshold:
    'The model was not confident enough to rule out the supported conditions.',
};

export default function Results() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const [devMode] = useDevMode();
  const {
    imageUri,
    annotatedImageUrl,
    disease,
    confidence,
    farmName,
    pigId,
    screeningId,
    notes,
    box,
    savePending,
    outcome: outcomeParam,
    retake,
    reasons,
    modelVersion,
    policyVersion,
    classScores: classScoresParam,
    topDiseaseScore: topDiseaseScoreParam,
    secondDiseaseScore: secondDiseaseScoreParam,
    ambiguityGap: ambiguityGapParam,
    imageQualityStatus: imageQualityStatusParam,
    subjectCheckStatus: subjectCheckStatusParam,
    processingTimeMs: processingTimeMsParam,
    thresholds: thresholdsParam,
  } = useLocalSearchParams();

  const [annotatedImageFailed, setAnnotatedImageFailed] = useState(false);
  const [failedOriginal, setFailedOriginal] = useState('');
  const [imageMode, setImageMode] = useState('annotated');
  const resolvedOriginal = useScreeningImageUri(
    imageUri
      ? String(imageUri)
      : Platform.OS === 'web' && screeningId
        ? `dermaswine-screening-image:${String(screeningId)}`
        : ''
  );

  const parsedBox = useMemo(() => {
    if (!box) return null;
    try {
      const val = JSON.parse(String(box));
      return Array.isArray(val) && val.length === 4 ? val : null;
    } catch {
      return null;
    }
  }, [box]);

  const viewSavedResult = () => {
    if (savePending === '1') {
      confirmAction({
        title: 'Save from camera',
        message: 'This result could not be saved. Return to the camera preview and tap Save to retry.',
        confirmText: 'Return to Camera',
        onConfirm: () => router.back(),
      });
      return;
    }
    router.replace('/History');
    showToast('Result saved in Screening History.');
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

  const primaryLabel = normalizeClassLabel(disease);
  // Outcome comes from the backend decision. Records saved before V2 carry no outcome
  // and are shown as stored (no client-side thresholds are applied).
  const outcome =
    String(outcomeParam || '') ||
    (String(disease) === 'inconclusive'
      ? OUTCOME.INCONCLUSIVE
      : primaryLabel === 'healthy'
        ? OUTCOME.NO_SIGNS
        : OUTCOME.DISEASE);
  const isInconclusive = outcome === OUTCOME.INCONCLUSIVE;
  const isNoSigns = outcome === OUTCOME.NO_SIGNS;
  const needsReview = isInconclusive;
  const info = getRecommendations(String(disease));
  const confidenceValue = Math.min(1, Math.max(0, Number(confidence) || 0));
  const retakeTips = parseList(retake);
  const reviewReasons = parseList(reasons)
    .map((code) => UNCERTAINTY_TEXT[code])
    .filter(Boolean);
  const reviewReason =
    reviewReasons[0] || 'The model could not reach a reliable conclusion for this photo.';
  const accent =
    confidenceValue >= 0.8
      ? colors.healthy
      : confidenceValue >= 0.7
        ? colors.warning
        : colors.danger;
  const confidenceTone =
    confidenceValue >= 0.8 ? 'healthy' : confidenceValue >= 0.7 ? 'warning' : 'danger';
  const confidenceChipLabel =
    confidenceValue >= 0.8
      ? 'High confidence'
      : confidenceValue >= 0.7
        ? 'Moderate confidence'
        : 'Low confidence';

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
      needsReview
        ? 'Screening result: Inconclusive'
        : isNoSigns
          ? 'Screening result: No visible signs of supported diseases detected (not a health clearance)'
          : `Screening result: ${info.title}`,
      needsReview
        ? `Highest disease model score: ${pct}%`
        : `${isNoSigns ? 'No-visible-signs' : info.title} model score: ${pct}% (raw model score, not a calibrated probability)`,
      modelVersion ? `Model: ${String(modelVersion)} / ${String(policyVersion || '')}` : '',
      notes ? `Field notes: ${String(notes)}` : '',
      ...(needsReview ? [reviewReason, 'Share the photo and screening report with a veterinarian.'] : [
        `Treatment reference: ${info.treatment}`,
        `Management reference: ${info.management}`,
        `Biosecurity reference: ${info.biosecurity}`,
      ]),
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

  const headerShareButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Share / Copy Report"
      hitSlop={8}
      onPress={copyReport}
      style={({ pressed }) => [
        styles.headerShareBtn,
        {
          backgroundColor: colors.light,
          borderColor: colors.border,
        },
        pressed && styles.pressedChip,
      ]}
    >
      <Ionicons name="share-outline" size={16} color={colors.primary} />
      <AppText variant="label" color={colors.primary} style={styles.headerShareText}>
        Share
      </AppText>
    </Pressable>
  );

  return (
    <ScreenContainer header={<ScreenHeader title="Screening Result" right={headerShareButton} />}>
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
      <Card
        style={[
          styles.assessmentCard,
          { borderLeftWidth: 4, borderLeftColor: accent },
        ]}
        padding={18}
      >
        <View style={styles.assessmentTop}>
          <View style={styles.chipRow}>
            {needsReview ? (
              <StatusChip label="Inconclusive" tone="warning" />
            ) : (
              <StatusChip label={confidenceChipLabel} tone={confidenceTone} />
            )}
            {String(screeningId || '').startsWith('DEMO-') ? (
              <StatusChip label="Demo" tone="warning" icon="flask-outline" />
            ) : null}
          </View>
          <View
            style={[
              styles.scoreBadge,
              {
                backgroundColor:
                  accent === colors.healthy
                    ? colors.healthyBg
                    : accent === colors.danger || accent === colors.high
                      ? colors.dangerBg
                      : colors.warningBg,
              },
            ]}
          >
            <AppText variant="label" color={accent} style={styles.scoreBadgeText}>
              {Math.round(confidenceValue * 100)}%
            </AppText>
          </View>
        </View>

        <AppText variant="pageTitle" style={styles.conditionTitle}>
          {needsReview ? 'Inconclusive screening' : info.title}
        </AppText>
        {needsReview ? (
          <AppText variant="caption" color={colors.textMuted} style={styles.shortName}>
            {reviewReason}
          </AppText>
        ) : info.shortName && info.shortName !== info.title ? (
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
          label={needsReview ? 'Highest disease score' : 'Confidence score'}
          value={confidenceValue}
          color={accent}
          style={styles.meter}
        />

      </Card>

      <View
        style={[
          styles.nextStep,
          { backgroundColor: colors.warningBg, borderColor: warningBorder },
        ]}
      >
        <Ionicons
          name={needsReview ? 'camera-outline' : 'shield-checkmark-outline'}
          size={18}
          color={colors.warning}
        />
        <View style={styles.flex1}>
          <AppText variant="label" color={colors.warningText}>
            {needsReview
              ? 'Retake a close-up in good light'
              : isNoSigns
                ? 'Not a health clearance. See a vet if you notice symptoms'
                : 'Confirm with a vet before treatment'}
          </AppText>
          {needsReview && (
            <View style={styles.nextStepDetail}>
              {(retakeTips.length ? retakeTips : ['Fill the frame with the affected skin in bright, even light.']).map((tip) => (
                <AppText key={tip} variant="caption" color={colors.warningText}>
                  • {tip}
                </AppText>
              ))}
            </View>
          )}
        </View>
      </View>

      {!needsReview && (
        <Accordion title="Care guidance" icon="document-text-outline" style={styles.guidance}>
          <View style={styles.guidanceBody}>
            {SECTIONS.map(({ key, title }) => (
              <View key={key} style={styles.guidanceSection}>
                <AppText variant="label">{title}</AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {info[key]}
                </AppText>
              </View>
            ))}
          </View>
        </Accordion>
      )}

      {devMode && (
        <Accordion title="Developer Debug Panel" icon="code-slash-outline" style={styles.guidance}>
          <View style={styles.guidanceBody}>
            {(() => {
              const scores = parseObject(classScoresParam) || {};
              const thr = parseObject(thresholdsParam) || POLICY2_DEFAULTS;
              const rawReasons = parseList(reasons);
              const decisionLabel = needsReview
                ? 'Inconclusive'
                : isNoSigns
                  ? 'Healthy (No visible signs)'
                  : info.title;
              const decisionReasonText = needsReview
                ? `${reviewReason}${rawReasons.length ? ` (${rawReasons.join(', ')})` : ''}`
                : isNoSigns
                  ? 'Healthy score met threshold and highest disease score stayed below veto.'
                  : 'Top disease score met threshold and cleared ambiguity margin.';
              const latencyVal = Number(processingTimeMsParam);
              const rows = [
                ['Exudative Epidermitis', fmtScore(scores.exudative_epidermitis)],
                ['Healthy', fmtScore(scores.healthy)],
                ['Sarcoptic Mange', fmtScore(scores.sarcoptic_mange)],
                ['Swine Pox', fmtScore(scores.swine_pox)],
                ['Highest disease score', fmtScore(topDiseaseScoreParam)],
                ['Second-highest disease score', fmtScore(secondDiseaseScoreParam)],
                ['Ambiguity gap', fmtScore(ambiguityGapParam)],
                ['Disease threshold', fmtScore(thr.disease_threshold)],
                ['Healthy threshold', fmtScore(thr.healthy_threshold)],
                ['Disease veto', fmtScore(thr.disease_veto)],
                ['Ambiguity margin', fmtScore(thr.ambiguity_margin)],
                ['Final predicted class', decisionLabel],
                ['Decision reason', decisionReasonText],
                ['Image quality status', String(imageQualityStatusParam || 'not_evaluated')],
                ['Subject validation status', String(subjectCheckStatusParam || 'not_evaluated')],
                ['Model version', String(modelVersion || '—')],
                ['Policy version', String(policyVersion || '—')],
                [
                  'Inference latency',
                  Number.isFinite(latencyVal) && latencyVal > 0 ? `${latencyVal.toFixed(1)} ms` : '—',
                ],
              ];
              return (
                <>
                  {rows.map(([label, val]) => (
                    <View key={label} style={styles.guidanceSection}>
                      <AppText variant="label">{label}</AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {val}
                      </AppText>
                    </View>
                  ))}
                  <AppText variant="caption" color={colors.textMuted}>
                    Raw model scores are uncalibrated detection confidences, not clinical probabilities.
                  </AppText>
                </>
              );
            })()}
          </View>
        </Accordion>
      )}

      {/* Primary Actions */}
      <View style={styles.actions}>
        <Button
          label={needsReview ? 'Scan Again' : 'Screen Another'}
          icon="scan-outline"
          variant="secondary"
          size="md"
          style={styles.actionButton}
          onPress={screenAnother}
        />
        <Button
          label="Save Result"
          icon="bookmark-outline"
          size="md"
          style={styles.actionButton}
          onPress={viewSavedResult}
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
    flexWrap: 'wrap',
    gap: 6,
  },
  headerShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  headerShareText: {
    fontSize: 12.5,
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  scoreBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  pressedChip: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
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
  nextStep: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  nextStepDetail: {
    marginTop: 3,
  },
  guidance: {
    marginTop: 10,
  },
  guidanceBody: {
    gap: 12,
    paddingTop: 2,
  },
  guidanceSection: {
    gap: 3,
  },
  actions: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
  },
});
