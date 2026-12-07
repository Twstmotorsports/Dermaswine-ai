import React, { useEffect, useState } from 'react';
import {
  Image,
  View,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  Card,
  ConditionThumb,
  SectionHeader,
  StatusChip,
} from '../../components/ui';
import {
  radius,
  spacing,
} from '../../theme';
import { useAppTheme } from '../../services/themeMode';
import {
  FEATURED_CONDITIONS,
  getRecommendations,
} from '../../services/YOLOService';
import {
  subscribeToScreenings,
  subscribeToAuth,
  deleteScreening,
} from '../../services/FirebaseService';
import {
  isDemoMode,
  subscribeToDemoMode,
  subscribeToDemoScreenings,
  deleteDemoScreening,
} from '../../services/demoMode';
import { confirmAction } from '../../utils/dialog';
import { DISEASE_REFERENCE_PHOTOS } from '../../data/diseaseReferencePhotos';
import { getScreeningImageCandidates } from '../../services/screeningImages';

const REF_META = {
  healthy: { hint: 'Smooth even skin', badge: 'Healthy' },
  exudative_epidermitis: { hint: 'Greasy brown coat', badge: 'High concern' },
  sarcoptic_mange: { hint: 'Itching & crusts', badge: 'High concern' },
  swine_pox: { hint: 'Red raised scabs', badge: 'Moderate' },
};

const formatShortDate = (value) => {
  if (!value) return '';
  const date = value?.toMillis ? new Date(value.toMillis()) : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export default function Home() {
  const router = useRouter();
  const { colors, dark } = useAppTheme();
  const [recent, setRecent] = useState([]);
  const [demo, setDemo] = useState(isDemoMode());

  useEffect(() => subscribeToDemoMode(setDemo), []);

  useEffect(() => {
    let unsubscribeScreenings = () => {};

    if (demo) {
      unsubscribeScreenings = subscribeToDemoScreenings((items) => {
        setRecent((items || []).slice(0, 3));
      });
      return () => unsubscribeScreenings();
    }

    const unsubscribeAuth = subscribeToAuth(() => {
      unsubscribeScreenings();
      unsubscribeScreenings = subscribeToScreenings((items) => {
        setRecent((items || []).slice(0, 3));
      });
    });

    return () => {
      unsubscribeAuth();
      unsubscribeScreenings();
    };
  }, [demo]);

  const confirmDelete = (item) => {
    confirmAction({
      title: 'Delete this scan?',
      message: 'The screening record will be removed from your history.',
      confirmText: 'Delete',
      destructive: true,
      onConfirm: async () => {
        if (demo) {
          await deleteDemoScreening(item.id);
        } else {
          await deleteScreening(item.id);
        }
      },
    });
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Espresso Curved Hero (matches DermaSwine_AI prototype) */}
      <View style={[styles.hero, { backgroundColor: colors.hero }]}>
        <View style={styles.heroGlowRight} pointerEvents="none" />
        <View style={styles.heroGlowLeft} pointerEvents="none" />

        <AppText variant="caption" color="rgba(255,255,255,0.72)" style={styles.heroOverline}>
          Davao Region · Field screening
        </AppText>
        <AppText variant="display" color="#FFFFFF" style={styles.heroTitle}>
          Screen swine skin
        </AppText>
        <AppText variant="supporting" color="rgba(255,255,255,0.8)" style={styles.heroSub}>
          Take or upload a close-up of the skin. Results in seconds.
        </AppText>

        <Pressable
          onPress={() => router.push('/detect')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.heroBtn,
            { backgroundColor: dark ? '#F6EEE5' : '#F8F4EE' },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="scan-outline" size={19} color="#4A2C1A" />
          <AppText variant="bodyStrong" color="#4A2C1A" style={styles.heroBtnText}>
            Start Screening
          </AppText>
        </Pressable>
      </View>

      {/* Overlapping Quick-Action Sheet */}
      <View style={styles.bodyPad}>
        <Card style={styles.overlapCard} padding={10}>
          <View style={styles.quickGrid}>
            <Pressable
              onPress={() => router.navigate('/farms')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.quickBtn, pressed && styles.pressed]}
            >
              <View style={[styles.quickIcon, { backgroundColor: colors.light }]}>
                <Ionicons name="paw-outline" size={19} color={colors.accent} />
              </View>
              <AppText variant="cardTitle" style={styles.quickLabel}>
                Farms & Pigs
              </AppText>
            </Pressable>

            <View style={[styles.quickDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => router.navigate('/history?section=analytics')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.quickBtn, pressed && styles.pressed]}
            >
              <View style={[styles.quickIcon, { backgroundColor: colors.light }]}>
                <Ionicons name="bar-chart-outline" size={19} color={colors.accent} />
              </View>
              <AppText variant="cardTitle" style={styles.quickLabel}>
                Analytics
              </AppText>
            </Pressable>
          </View>
        </Card>

        {/* Recent Screenings */}
        {recent.length > 0 && (
          <View style={styles.section}>
            <SectionHeader
              title="Recent Screenings"
              actionLabel="View all"
              onAction={() => router.push('/History')}
            />

            <Card padding={4}>
              {recent.map((item, idx) => {
                const diseaseKey = item.predictedDisease || item.label;
                const condition = getRecommendations(diseaseKey);
                const thumbUri = getScreeningImageCandidates(item);
                const confidencePct = Math.round((Number(item.confidence) || 0) * 100);
                const subLine = [
                  item.farmName || 'No farm',
                  item.pigId ? item.pigId : '',
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <Pressable
                    key={item.id}
                    onLongPress={() => confirmDelete(item)}
                    onPress={() =>
                      router.push({
                        pathname: '/Results',
                        params: {
                          imageUri: thumbUri[0] || item.uploadedImageUrl || item.imageUri || '',
                          annotatedImageUrl: item.annotatedImageUrl || '',
                          disease: diseaseKey,
                          outcome: item.scanOutcome || '',
                          confidence: String(item.confidence ?? ''),
                          alternatives: JSON.stringify(item.alternatives || []),
                          reasons: JSON.stringify(item.uncertaintyReasons || []),
                          modelVersion: item.modelVersion || '',
                          policyVersion: item.policyVersion || '',
                          farmName: item.farmName || '',
                          pigId: item.pigId || '',
                          screeningId: item.screeningId || '',
                          notes: item.notes || '',
                        },
                      })
                    }
                    style={({ pressed }) => [
                      styles.recentRow,
                      idx < recent.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                      },
                      pressed && { backgroundColor: colors.surfaceSubtle },
                    ]}
                  >
                    <ConditionThumb
                      uri={thumbUri}
                      diseaseKey={diseaseKey}
                      size={44}
                    />

                    <View style={styles.recentBody}>
                      <AppText variant="cardTitle" numberOfLines={1}>
                        {condition.title}
                      </AppText>
                      <AppText
                        variant="caption"
                        color={colors.textMuted}
                        numberOfLines={1}
                        style={styles.recentMeta}
                      >
                        {subLine}
                      </AppText>
                    </View>

                    <View style={styles.recentRight}>
                      <StatusChip
                        label={`${confidencePct}%`}
                        severity={condition.severity}
                      />
                      <AppText variant="caption" color={colors.textMuted}>
                        {formatShortDate(item.screeningDate || item.createdAt)}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          </View>
        )}

        {/* All 4 Disease References in 2x2 Grid */}
        <View style={styles.section}>
          <SectionHeader
            title="Disease Reference"
            actionLabel="All 4"
            onAction={() => router.push('/Diseases')}
          />

          <View style={styles.refGrid}>
            {FEATURED_CONDITIONS.map((condition) => {
              const meta = REF_META[condition.id] || {
                hint: condition.shortName || '',
                badge: condition.severity === 'none' ? 'Healthy' : 'Concern',
              };
              return (
                <Card
                  key={condition.id}
                  style={styles.refCard}
                  padding={14}
                  onPress={() => router.push(`/disease/${condition.id}`)}
                >
                  <View style={styles.refTop}>
                    <Image
                      source={DISEASE_REFERENCE_PHOTOS[condition.id].image}
                      style={styles.refPhoto}
                      resizeMode="cover"
                    />
                    <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                  </View>
                  <AppText variant="cardTitle" style={styles.refTitle} numberOfLines={2}>
                    {condition.title}
                  </AppText>
                  <AppText
                    variant="caption"
                    color={colors.textMuted}
                    style={styles.refHint}
                    numberOfLines={1}
                  >
                    {meta.hint}
                  </AppText>
                  <StatusChip
                    label={meta.badge}
                    severity={condition.severity}
                    style={styles.refChip}
                  />
                </Card>
              );
            })}
          </View>
        </View>

        {/* How It Works Row */}
        <Card
          style={styles.howRow}
          padding={14}
          onPress={() => router.push('/HowItWorks')}
        >
          <View style={styles.howInner}>
            <Ionicons name="information-circle-outline" size={20} color={colors.accent} />
            <AppText variant="cardTitle" style={styles.flex1}>
              How it works
            </AppText>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </View>
        </Card>

        <AppText variant="caption" color={colors.textMuted} align="center" style={styles.disclaimer}>
          Preliminary screening only. Confirm with a licensed veterinarian.
        </AppText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: 32 },
  flex1: { flex: 1 },
  hero: {
    paddingHorizontal: spacing.screen,
    paddingTop: 10,
    paddingBottom: 64,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
    position: 'relative',
  },
  heroGlowRight: {
    position: 'absolute',
    right: -50,
    top: -60,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  heroGlowLeft: {
    position: 'absolute',
    left: -70,
    bottom: -55,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(230,180,130,0.16)',
  },
  heroOverline: { fontFamily: 'Satoshi-Medium' },
  heroTitle: { marginTop: 4 },
  heroSub: { marginTop: 6 },
  heroBtn: {
    marginTop: 18,
    minHeight: 52,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  heroBtnText: { fontSize: 15 },
  bodyPad: { paddingHorizontal: spacing.screen },
  overlapCard: {
    marginTop: -42,
    borderRadius: 22,
  },
  quickGrid: {
    flexDirection: 'row',
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  quickLabel: { flex: 1, minWidth: 0 },
  quickDivider: {
    alignSelf: 'center',
    width: 1,
    height: 28,
    marginHorizontal: 4,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { marginTop: 22 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  recentThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  recentThumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentBody: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  recentMeta: { marginTop: 2 },
  recentRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  refGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  refCard: {
    width: '48.4%',
  },
  refTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  refPhoto: {
    flex: 1,
    height: 82,
    borderRadius: 12,
  },
  refStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  refDot: { width: 9, height: 9, borderRadius: 5 },
  refTitle: { marginTop: 10, fontSize: 14.5, lineHeight: 19 },
  refHint: { marginTop: 3, fontSize: 11.5 },
  refChip: { marginTop: 10 },
  howRow: { marginTop: 18 },
  howInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  disclaimer: {
    marginTop: 16,
    paddingHorizontal: 8,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});
