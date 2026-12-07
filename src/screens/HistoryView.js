import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  ConditionThumb,
  EmptyState,
  IconButton,
  ScreenContainer,
  ScreenHeader,
  StatusChip,
} from '../components/ui';
import { fontFamily, radius } from '../theme';
import { useAppTheme } from '../services/themeMode';
import { getRecommendations } from '../services/YOLOService';
import {
  subscribeToAuth,
  getCurrentUser,
  subscribeToScreenings,
  deleteScreening,
  historyBackend,
} from '../services/FirebaseService';
import {
  isDemoMode,
  subscribeToDemoMode,
  subscribeToDemoScreenings,
  deleteDemoScreening,
} from '../services/demoMode';
import { confirmAction } from '../utils/dialog';
import { getScreeningImageCandidates } from '../services/screeningImages';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'suspected', label: 'Suspected' },
  { key: 'healthy', label: 'Healthy' },
];

const formatDate = (value) => {
  if (!value) return 'N/A';
  const date = value?.toMillis ? new Date(value.toMillis()) : new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

function MetaRow({ label, value }) {
  const { colors } = useAppTheme();
  if (!value) return null;
  return (
    <View style={[metaStyles.metaRow, { borderBottomColor: colors.border }]}>
      <AppText variant="caption" color={colors.textMuted} style={metaStyles.metaLabel}>
        {label}
      </AppText>
      <AppText variant="label" color={colors.text} style={metaStyles.metaValue}>
        {String(value)}
      </AppText>
    </View>
  );
}

const metaStyles = StyleSheet.create({
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 12,
  },
  metaLabel: { flexShrink: 0 },
  metaValue: { flex: 1, textAlign: 'right' },
});

export default function History({ embedded = false } = {}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [user, setUser] = useState(getCurrentUser());
  const [demo, setDemo] = useState(isDemoMode());
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cloudLoadFailed, setCloudLoadFailed] = useState(false);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [detailItem, setDetailItem] = useState(null);

  useEffect(() => subscribeToDemoMode(setDemo), []);

  useEffect(() => {
    let unsubscribeScreenings = () => {};

    if (demo) {
      unsubscribeScreenings = subscribeToDemoScreenings((nextItems) => {
        setCloudLoadFailed(false);
        setItems(nextItems || []);
        setLoading(false);
      });
      return () => unsubscribeScreenings();
    }

    const unsubscribeAuth = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      unsubscribeScreenings();

      setItems([]);
      setDetailItem(null);
      setCloudLoadFailed(false);
      setLoading(true);
      unsubscribeScreenings = subscribeToScreenings((nextItems) => {
        setItems(nextItems || []);
        setLoading(false);
      }, { onError: () => setCloudLoadFailed(true) });
    });

    return () => {
      unsubscribeAuth();
      unsubscribeScreenings();
    };
  }, [demo]);

  const counts = useMemo(() => {
    let healthy = 0;
    let suspected = 0;
    items.forEach((item) => {
      const key = String(item.predictedDisease || item.label || '').toLowerCase();
      if (key.includes('healthy')) healthy += 1;
      else suspected += 1;
    });
    return { all: items.length, healthy, suspected };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const diseaseKey = String(item.predictedDisease || item.label || '').toLowerCase();
      const isHealthy = diseaseKey.includes('healthy');

      if (filter === 'healthy' && !isHealthy) return false;
      if (filter === 'suspected' && isHealthy) return false;

      if (!q) return true;
      const info = getRecommendations(diseaseKey);
      const haystack = [
        info.title,
        info.shortName,
        item.farmName,
        item.pigId,
        item.screeningId,
        diseaseKey,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, filter, search]);

  const confirmDelete = (item) => {
    confirmAction({
      title: 'Delete this screening?',
      message: 'The screening record and its recommendations will be removed.',
      confirmText: 'Delete',
      destructive: true,
      onConfirm: async () => {
        if (detailItem?.id === item.id) setDetailItem(null);
        if (demo) {
          await deleteDemoScreening(item.id);
        } else {
          await deleteScreening(item.id);
        }
      },
    });
  };

  const openRecord = (item) => {
    setDetailItem(null);
    const candidates = getScreeningImageCandidates(item);
    router.push({
      pathname: '/Results',
      params: {
        imageUri: candidates[0] || item.uploadedImageUrl || item.imageUri || '',
        annotatedImageUrl: item.annotatedImageUrl || '',
        disease: item.predictedDisease || item.label,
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
    });
  };

  const detailInfo = detailItem
    ? getRecommendations(detailItem.predictedDisease || detailItem.label)
    : null;

  return (
    <ScreenContainer header={embedded ? null : <ScreenHeader title="Screening History" />}>
      {!user && historyBackend === 'local' && (
        <Card variant="tinted" padding={12} style={styles.localNotice}>
          <View style={styles.localRow}>
            <Ionicons name="phone-portrait-outline" size={16} color={colors.primary} />
            <AppText variant="caption" color={colors.primary} style={styles.flex1}>
              On-device records · Sign in to sync
            </AppText>
          </View>
        </Card>
      )}

      {cloudLoadFailed && (
        <Card variant="tinted" padding={12} style={styles.localNotice}>
          <AppText variant="caption" color={colors.textMuted}>
            Some cloud scans could not be loaded. Check your connection and reopen the app to retry.
          </AppText>
        </Card>
      )}

      {items.length > 0 && (
        <>
          {/* Compact Summary Strip */}
          <Card padding={14} style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryStat}>
                <AppText variant="sectionTitle">{counts.all}</AppText>
                <AppText variant="caption" color={colors.textMuted}>Total</AppText>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryStat}>
                <AppText variant="sectionTitle" color={colors.healthy}>
                  {counts.healthy}
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>Healthy</AppText>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryStat}>
                <AppText variant="sectionTitle" color={colors.danger}>
                  {counts.suspected}
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>Suspected</AppText>
              </View>
            </View>
          </Card>

          {/* Search & Filters */}
          <View style={styles.controls}>
            <View style={styles.searchWrap}>
              <Ionicons name="search-outline" size={17} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search condition, farm, pig ID, or code"
                placeholderTextColor={colors.textSoft}
                value={search}
                onChangeText={setSearch}
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={17} color={colors.textSoft} />
                </Pressable>
              )}
            </View>

            <View style={styles.filterRow}>
              {FILTERS.map((f) => {
                const active = filter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setFilter(f.key)}
                  >
                    <AppText
                      variant="label"
                      color={active ? colors.white : colors.textSecondary}
                    >
                      {f.label} ({counts[f.key]})
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </>
      )}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <AppText variant="supporting" color={colors.textMuted}>
            Loading screenings…
          </AppText>
        </View>
      ) : items.length === 0 && cloudLoadFailed ? null : items.length === 0 ? (
        <EmptyState
          icon="time-outline"
          title="No saved screenings yet"
          description="Run a screening to save predictions, images, and recommendations here."
          actionLabel="New Screening"
          onAction={() => router.push('/detect')}
          style={styles.empty}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title="No matching records"
          description="Try clearing your search or switching the filter."
          actionLabel="Show All"
          onAction={() => {
            setSearch('');
            setFilter('all');
          }}
          style={styles.empty}
        />
      ) : (
        <View style={styles.list}>
          {filteredItems.map((item) => {
            const diseaseKey = item.predictedDisease || item.label;
            const info = getRecommendations(diseaseKey);
            const confidence = Math.round((Number(item.confidence) || 0) * 100);
            const thumbUri = getScreeningImageCandidates(item);
            const tags = [
              item.farmName || item.farmIdentification || null,
              item.pigId ? `Pig ${item.pigId}` : null,
              item.screeningStatus || 'Completed',
            ].filter(Boolean);

            return (
              <Card key={item.id} padding={13}>
                <Pressable
                  onPress={() => openRecord(item)}
                  onLongPress={() => confirmDelete(item)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.85 }]}
                >
                  <ConditionThumb
                    uri={thumbUri}
                    diseaseKey={diseaseKey}
                    size={60}
                    radius={14}
                  />

                  <View style={styles.rowBody}>
                    <View style={styles.rowTop}>
                      <AppText variant="cardTitle" style={styles.flex1} numberOfLines={1}>
                        {info.title}
                      </AppText>
                      <StatusChip
                        label={`${confidence}%`}
                        severity={info.severity}
                        solid
                      />
                    </View>

                    <AppText variant="caption" color={colors.textMuted} style={styles.date}>
                      {formatDate(item.screeningDate || item.createdAt)}
                    </AppText>

                    <View style={styles.tagsRow}>
                      {tags.map((tag) => (
                        <View key={tag} style={styles.tag}>
                          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                            {tag}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                </Pressable>

                <View style={styles.rowFooter}>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation?.();
                      setDetailItem(item);
                    }}
                    hitSlop={6}
                    style={styles.detailLink}
                  >
                    <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
                    <AppText variant="label" color={colors.primary}>
                      Record details
                    </AppText>
                  </Pressable>

                  <IconButton
                    icon="trash-outline"
                    variant="danger"
                    size={16}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      confirmDelete(item);
                    }}
                    accessibilityLabel="Delete screening"
                    style={styles.deleteBtn}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {/* Detailed Record BottomSheet */}
      <BottomSheet
        visible={Boolean(detailItem)}
        title={detailInfo?.title || 'Screening Details'}
        onClose={() => setDetailItem(null)}
        footer={
          detailItem ? (
            <View style={styles.sheetActions}>
              <Button
                label="Delete"
                variant="outline"
                size="md"
                onPress={() => confirmDelete(detailItem)}
              />
              <Button
                label="Open Full Result"
                size="md"
                onPress={() => openRecord(detailItem)}
                style={styles.flex1}
              />
            </View>
          ) : null
        }
      >
        {detailItem && detailInfo ? (
          <View style={styles.sheetContent}>
            <Card variant="subtle" padding={14}>
              <MetaRow label="Screening ID" value={detailItem.screeningId || detailItem.id} />
              <MetaRow label="Predicted condition" value={detailInfo.title} />
              <MetaRow
                label="Confidence"
                value={`${Math.round((Number(detailItem.confidence) || 0) * 100)}%`}
              />
              <MetaRow
                label="Date"
                value={formatDate(detailItem.screeningDate || detailItem.createdAt)}
              />
              <MetaRow
                label="User"
                value={
                  detailItem.userDisplayName ||
                  detailItem.userEmail ||
                  (user ? user.displayName || user.email : 'Guest (this device)')
                }
              />
              <MetaRow
                label="Farm"
                value={detailItem.farmName || detailItem.farmIdentification || 'Not specified'}
              />
              <MetaRow label="Pig ID" value={detailItem.pigId || detailItem.pigTag || 'Not specified'} />
              <MetaRow label="Field notes" value={detailItem.notes || ''} />
              <MetaRow label="Status" value={detailItem.screeningStatus || 'Completed'} />
            </Card>

            {detailItem.alternatives?.length > 0 && (
              <AppText variant="caption" color={colors.textMuted} style={styles.sheetAlt}>
                Also considered:{' '}
                {detailItem.alternatives
                  .map(
                    (a) =>
                      `${getRecommendations(a.label).shortName} ${Math.round(
                        (Number(a.confidence) || 0) * 100
                      )}%`
                  )
                  .join(' · ')}
              </AppText>
            )}
          </View>
        ) : null}
      </BottomSheet>
    </ScreenContainer>
  );
}

const createStyles = (colors) => StyleSheet.create({
  flex1: { flex: 1 },
  localNotice: { marginBottom: 14 },
  localRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  summaryCard: { marginBottom: 14 },
  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  summaryStat: { flex: 1, alignItems: 'center', gap: 2 },
  summaryDivider: { width: 1, height: 32, backgroundColor: colors.border },
  controls: { gap: 10, marginBottom: 14 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 13,
    minHeight: 46,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: colors.text,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  loading: { marginTop: 36, alignItems: 'center', gap: 10 },
  empty: { marginTop: 12 },
  list: { gap: 10 },
  rowMain: { flexDirection: 'row', alignItems: 'flex-start' },
  thumb: {
    width: 60,
    height: 60,
    borderRadius: radius.md - 2,
    backgroundColor: colors.surfaceSubtle,
  },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, marginLeft: 12 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { marginTop: 3 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tag: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
    maxWidth: 140,
  },
  rowFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
  },
  sheetContent: { gap: 12 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 5,
  },
  metaLabel: { flex: 1 },
  metaValue: { flex: 1.3, textAlign: 'right' },
  sheetAlt: { marginTop: 2 },
  sheetActions: { flexDirection: 'row', gap: 10 },
});
