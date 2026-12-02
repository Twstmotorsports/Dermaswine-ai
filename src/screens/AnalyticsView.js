import React, { useEffect, useMemo, useState } from 'react';
import { Platform, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  Card,
  ScreenContainer,
  ScreenHeader,
} from '../components/ui';
import { radius } from '../theme';
import { useAppTheme } from '../services/themeMode';
import {
  subscribeToAuth,
  getCurrentUser,
  subscribeToScreenings,
  subscribeToPigs,
  getScreeningAnalytics,
} from '../services/FirebaseService';
import {
  isDemoMode,
  subscribeToDemoMode,
  subscribeToDemoScreenings,
  subscribeToDemoPigs,
} from '../services/demoMode';

const CLASS_ORDER = [
  { key: 'healthy', title: 'Healthy Skin' },
  { key: 'exudative_epidermitis', title: 'Exudative Epidermitis' },
  { key: 'sarcoptic_mange', title: 'Sarcoptic Mange' },
  { key: 'swine_pox', title: 'Swine Pox' },
];

const normalizeKey = (label) => {
  const s = String(label || '').toLowerCase().trim();
  if (s.includes('healthy')) return 'healthy';
  if (s.includes('exudative') || s.includes('epidermitis') || s.includes('greasy')) {
    return 'exudative_epidermitis';
  }
  if (s.includes('mange') || s.includes('scabies')) return 'sarcoptic_mange';
  if (s.includes('pox')) return 'swine_pox';
  return s;
};

function DonutChart({ segments, total, colors }) {
  const circumference = 2 * Math.PI * 52; // ~326.73

  if (Platform.OS === 'web') {
    let offset = 0;
    return (
      <View style={donutStyles.wrap}>
        <svg
          viewBox="0 0 120 120"
          width="156"
          height="156"
          fill="none"
          style={{ transform: 'rotate(-90deg)' }}
        >
          <circle
            cx="60"
            cy="60"
            r="52"
            stroke={colors.surfaceSubtle}
            strokeWidth="14"
          />
          {total > 0 &&
            segments.map((seg) => {
              if (!seg.count) return null;
              const len = (seg.count / total) * circumference;
              const dash = Math.max(len - 4, 0);
              const el = (
                <circle
                  key={seg.key}
                  cx="60"
                  cy="60"
                  r="52"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <View style={donutStyles.center} pointerEvents="none">
          <AppText variant="display" style={donutStyles.total}>
            {total}
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            Screenings
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        donutStyles.nativeRing,
        {
          borderColor: total > 0 ? colors.healthy : colors.surfaceSubtle,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <AppText variant="display" style={donutStyles.total}>
        {total}
      </AppText>
      <AppText variant="caption" color={colors.textMuted}>
        Screenings
      </AppText>
    </View>
  );
}

const donutStyles = StyleSheet.create({
  wrap: {
    width: 156,
    height: 156,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 6,
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  total: {
    fontSize: 30,
    lineHeight: 34,
  },
  nativeRing: {
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 14,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 6,
  },
});

export default function Analytics({ embedded = false } = {}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [user, setUser] = useState(getCurrentUser());
  const [demo, setDemo] = useState(isDemoMode());
  const [screenings, setScreenings] = useState([]);
  const [pigs, setPigs] = useState([]);

  useEffect(() => subscribeToDemoMode(setDemo), []);

  useEffect(() => {
    let unsubScreenings = () => {};
    let unsubPigs = () => {};

    if (demo) {
      unsubScreenings = subscribeToDemoScreenings(setScreenings);
      unsubPigs = subscribeToDemoPigs(setPigs);
      return () => {
        unsubScreenings();
        unsubPigs();
      };
    }

    const unsubAuth = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      unsubScreenings();
      unsubPigs();
      unsubScreenings = subscribeToScreenings(setScreenings);
      unsubPigs = subscribeToPigs(setPigs);
    });

    return () => {
      unsubAuth?.();
      unsubScreenings?.();
      unsubPigs?.();
    };
  }, [demo]);

  const analytics = useMemo(
    () => getScreeningAnalytics(screenings, pigs),
    [screenings, pigs]
  );

  const classColor = (key) => {
    if (key === 'healthy') return colors.healthy;
    if (key === 'exudative_epidermitis') return '#8F1D1D';
    if (key === 'sarcoptic_mange') return colors.danger;
    if (key === 'swine_pox') return colors.warning;
    return colors.primary;
  };

  const segments = useMemo(() => {
    const counts = {};
    analytics.diseaseDistribution.forEach((item) => {
      const k = normalizeKey(item.label);
      counts[k] = (counts[k] || 0) + item.count;
    });

    return CLASS_ORDER.map((cls) => {
      const count = counts[cls.key] || 0;
      const pct = analytics.totalScreenings
        ? Math.round((count / analytics.totalScreenings) * 100)
        : 0;
      return {
        key: cls.key,
        title: cls.title,
        count,
        pct,
        color: classColor(cls.key),
      };
    });
  }, [analytics.diseaseDistribution, analytics.totalScreenings, colors]); // eslint-disable-line react-hooks/exhaustive-deps

  const healthyPct = analytics.totalScreenings
    ? Math.round((analytics.healthyScreenings / analytics.totalScreenings) * 100)
    : 0;
  const maxTrend = Math.max(1, ...analytics.monthlyTrends.map((t) => t.count));

  return (
    <ScreenContainer header={embedded ? null : <ScreenHeader title="Analytics" />}>
      {!user && !embedded && (
        <Card variant="tinted" padding={12} style={styles.notice}>
          <View style={styles.noticeRow}>
            <Ionicons name="phone-portrait-outline" size={16} color={colors.primary} />
            <AppText variant="caption" color={colors.primary} style={styles.flex1}>
              On-device records · Sign in to sync
            </AppText>
          </View>
        </Card>
      )}

      {/* Disease Distribution Donut Ring + Bars (First) */}
      <Card padding={18}>
        <AppText variant="cardTitle" style={styles.cardHeading}>
          Disease distribution
        </AppText>

        <DonutChart
          segments={segments}
          total={analytics.totalScreenings}
          colors={colors}
        />

        <View style={styles.distList}>
          {segments.map((item) => (
            <View key={item.key}>
              <View style={styles.barHeader}>
                <AppText variant="bodyStrong" style={styles.flex1} numberOfLines={1}>
                  {item.title}
                </AppText>
                <AppText variant="label" color={colors.text}>
                  {item.count} · {item.pct}%
                </AppText>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${item.pct}%`,
                      backgroundColor: item.color,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      </Card>

      {/* Clean 2x2 Key Metrics Grid */}
      <View style={[styles.statRow, styles.sectionCard]}>
        <Card style={styles.statCard} padding={16}>
          <AppText variant="caption" color={colors.textMuted}>
            Total screenings
          </AppText>
          <AppText variant="display" style={styles.statVal}>
            {analytics.totalScreenings}
          </AppText>
        </Card>
        <Card style={styles.statCard} padding={16}>
          <AppText variant="caption" color={colors.textMuted}>
            Healthy pigs
          </AppText>
          <AppText variant="display" color={colors.healthy} style={styles.statVal}>
            {analytics.healthyPigs}
          </AppText>
        </Card>
      </View>

      <View style={[styles.statRow, styles.statRowGap]}>
        <Card style={styles.statCard} padding={16}>
          <AppText variant="caption" color={colors.textMuted}>
            Suspected cases
          </AppText>
          <AppText variant="display" color={colors.danger} style={styles.statVal}>
            {analytics.suspectedCases}
          </AppText>
        </Card>
        <Card style={styles.statCard} padding={16}>
          <AppText variant="caption" color={colors.textMuted}>
            Pigs with concern
          </AppText>
          <AppText variant="display" style={styles.statVal}>
            {analytics.suspectedPigs}
          </AppText>
        </Card>
      </View>

      {/* Healthy Insight Banner */}
      <Card variant="tinted" padding={14} style={styles.sectionCard}>
        <View style={styles.insightRow}>
          <View style={[styles.insightIcon, { backgroundColor: colors.surface }]}>
            <Ionicons name="leaf-outline" size={20} color={colors.healthy} />
          </View>
          <View style={styles.flex1}>
            <AppText variant="bodyStrong">
              {healthyPct}% of screenings looked healthy
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              Keep checking pigs weekly.
            </AppText>
          </View>
        </View>
      </Card>

      {/* Monthly Screening Trends */}
      <Card padding={18} style={styles.sectionCard}>
        <AppText variant="cardTitle" style={styles.cardHeading}>
          Monthly trends
        </AppText>
        {analytics.monthlyTrends.length === 0 ? (
          <AppText variant="supporting" color={colors.textMuted}>
            No monthly trend data yet.
          </AppText>
        ) : (
          <View style={styles.trendWrap}>
            {analytics.monthlyTrends.map((item, idx) => {
              const isLatest = idx === analytics.monthlyTrends.length - 1;
              return (
                <View key={item.month} style={styles.trendCol}>
                  <View
                    style={[
                      styles.trendBadge,
                      isLatest && { backgroundColor: colors.primary },
                    ]}
                  >
                    <AppText
                      variant="label"
                      color={isLatest ? '#FFFFFF' : colors.text}
                      style={styles.trendCount}
                    >
                      {item.count}
                    </AppText>
                  </View>
                  <View style={styles.trendBarArea}>
                    <View
                      style={[
                        styles.trendBar,
                        {
                          height: `${Math.max(12, (item.count / maxTrend) * 100)}%`,
                          backgroundColor: isLatest
                            ? colors.primary
                            : colors.surfaceSubtle,
                        },
                      ]}
                    />
                  </View>
                  <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                    {item.month}
                  </AppText>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      {/* Herd Summary */}
      <Card padding={18} style={styles.sectionCard}>
        <AppText variant="cardTitle" style={styles.cardHeading}>
          Summary
        </AppText>
        <View style={styles.summaryRow}>
          <AppText variant="supporting" color={colors.textMuted}>
            Healthy screening results
          </AppText>
          <AppText variant="bodyStrong">{analytics.healthyScreenings}</AppText>
        </View>
        <View style={[styles.summaryRow, styles.summaryBorder]}>
          <AppText variant="supporting" color={colors.textMuted}>
            Suspected screening cases
          </AppText>
          <AppText variant="bodyStrong">{analytics.suspectedCases}</AppText>
        </View>
        <View style={[styles.summaryRow, styles.summaryBorder]}>
          <AppText variant="supporting" color={colors.textMuted}>
            Tracked pigs
          </AppText>
          <AppText variant="bodyStrong">{pigs.length}</AppText>
        </View>

        <AppText variant="caption" color={colors.textMuted} style={styles.summaryNote}>
          Suspected cases are screenings predicted as Exudative Epidermitis,
          Sarcoptic Mange, or Swine Pox. Pig health status updates after linked
          screenings.
        </AppText>
      </Card>
    </ScreenContainer>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    flex1: { flex: 1 },
    notice: { marginBottom: 14 },
    noticeRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    statRow: { flexDirection: 'row', gap: 12 },
    statRowGap: { marginTop: 12 },
    statCard: { flex: 1 },
    statVal: { marginTop: 6, fontSize: 28, lineHeight: 32 },
    sectionCard: { marginTop: 14 },
    cardHeading: { marginBottom: 12 },
    distList: { gap: 12, marginTop: 14 },
    barHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 6,
    },
    barTrack: {
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceSubtle,
      overflow: 'hidden',
    },
    barFill: {
      height: '100%',
      borderRadius: radius.pill,
    },
    insightRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    insightIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    trendWrap: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 10,
      minHeight: 150,
    },
    trendCol: {
      flex: 1,
      alignItems: 'center',
      gap: 6,
    },
    trendBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 8,
    },
    trendCount: {
      fontSize: 11.5,
    },
    trendBarArea: {
      height: 90,
      width: '100%',
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    trendBar: {
      width: '72%',
      maxWidth: 36,
      borderTopLeftRadius: 8,
      borderTopRightRadius: 8,
      borderBottomLeftRadius: 4,
      borderBottomRightRadius: 4,
    },
    summaryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
    },
    summaryBorder: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    summaryNote: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
  });
