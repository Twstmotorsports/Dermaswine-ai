import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  FormField,
  IconButton,
  ScreenContainer,
  ScreenHeader,
  SectionHeader,
  StatusChip,
} from '../components/ui';
import { radius } from '../theme';
import { useAppTheme } from '../services/themeMode';
import {
  getCurrentUser,
  subscribeToAuth,
  subscribeToFarms,
  subscribeToPigs,
  saveFarm,
  deleteFarm,
  savePig,
  deletePig,
} from '../services/FirebaseService';
import {
  isDemoMode,
  subscribeToDemoMode,
  subscribeToDemoFarms,
  subscribeToDemoPigs,
  saveDemoFarm,
  deleteDemoFarm,
  saveDemoPig,
  deleteDemoPig,
} from '../services/demoMode';
import { confirmAction, showNotice } from '../utils/dialog';

const emptyFarm = { name: '', farmIdentification: '', location: '', contact: '', notes: '' };
const emptyPig = { farmId: '', farmName: '', pigId: '', breed: '', age: '', gender: '', weight: '', healthStatus: 'Healthy', notes: '' };

const healthTone = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'healthy') return 'healthy';
  if (s.includes('suspect') || s.includes('condition') || s.includes('disease')) return 'danger';
  return 'warning';
};

export default function FarmManagement({ embedded = false } = {}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [user, setUser] = useState(getCurrentUser());
  const [demo, setDemo] = useState(isDemoMode());
  const [farms, setFarms] = useState([]);
  const [pigs, setPigs] = useState([]);
  const [selectedFarmId, setSelectedFarmId] = useState(null);

  const [farmModal, setFarmModal] = useState(false);
  const [pigModal, setPigModal] = useState(false);
  const [farmDraft, setFarmDraft] = useState(emptyFarm);
  const [pigDraft, setPigDraft] = useState(emptyPig);
  const [editingFarmId, setEditingFarmId] = useState(null);
  const [editingPigId, setEditingPigId] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => subscribeToDemoMode(setDemo), []);

  useEffect(() => {
    let unsubFarms = () => {};
    let unsubPigs = () => {};

    if (demo) {
      unsubFarms = subscribeToDemoFarms((nextFarms) => {
        setFarms(nextFarms);
        setSelectedFarmId((prev) =>
          nextFarms.some((f) => f.id === prev) ? prev : null
        );
      });
      unsubPigs = subscribeToDemoPigs(setPigs);
      return () => {
        unsubFarms();
        unsubPigs();
      };
    }

    const unsubAuth = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      unsubFarms();
      unsubPigs();
      setSelectedFarmId(null);
      unsubFarms = subscribeToFarms(setFarms);
      unsubPigs = subscribeToPigs(setPigs);
    });

    return () => {
      unsubAuth?.();
      unsubFarms?.();
      unsubPigs?.();
    };
  }, [demo]);

  const selectedFarm = useMemo(() => {
    if (farms.length === 0) return null;
    if (selectedFarmId && farms.some((f) => f.id === selectedFarmId)) {
      return farms.find((f) => f.id === selectedFarmId) || null;
    }
    return farms[0];
  }, [farms, selectedFarmId]);

  const farmPigs = useMemo(
    () => pigs.filter((p) => p.farmId === (selectedFarm?.id || '')),
    [pigs, selectedFarm]
  );

  const openFarmModal = (farm = null) => {
    if (farm) {
      setEditingFarmId(farm.id);
      setFarmDraft({
        name: farm.name || '',
        farmIdentification: farm.farmIdentification || '',
        location: farm.location || '',
        contact: farm.contact || '',
        notes: farm.notes || '',
      });
    } else {
      setEditingFarmId(null);
      setFarmDraft(emptyFarm);
    }
    setFarmModal(true);
  };

  const openPigModal = (pig = null) => {
    if (!selectedFarm && !pig) {
      showNotice('Add a farm first', 'Register a farm before adding individual pigs.');
      return;
    }
    if (pig) {
      setEditingPigId(pig.id);
      setPigDraft({
        farmId: pig.farmId || selectedFarm?.id || '',
        farmName: pig.farmName || selectedFarm?.name || '',
        pigId: pig.pigId || '',
        breed: pig.breed || '',
        age: pig.age || '',
        gender: pig.gender || '',
        weight: pig.weight || '',
        healthStatus: pig.healthStatus || 'Healthy',
        notes: pig.notes || '',
      });
    } else {
      setEditingPigId(null);
      setPigDraft({ ...emptyPig, farmId: selectedFarm.id, farmName: selectedFarm.name || '' });
    }
    setPigModal(true);
  };

  const onSaveFarm = async () => {
    if (!farmDraft.name.trim()) {
      showNotice('Farm name required', 'Enter a farm name to continue.');
      return;
    }
    setSaving(true);
    const res = demo
      ? await saveDemoFarm({ ...farmDraft, id: editingFarmId || undefined })
      : await saveFarm({ ...farmDraft, id: editingFarmId || undefined });
    setSaving(false);
    if (!res.success) return showNotice('Could not save farm', res.error);
    setFarmModal(false);
    if (!editingFarmId && res.id) setSelectedFarmId(res.id);
  };

  const onSavePig = async () => {
    if (!pigDraft.pigId.trim()) {
      showNotice('Pig ID required', 'Enter a pig ID to continue.');
      return;
    }
    const farm = farms.find((f) => f.id === (pigDraft.farmId || selectedFarm?.id));
    if (!farm) {
      showNotice('Farm required', 'Select a farm for this pig.');
      return;
    }
    setSaving(true);
    const payload = {
      ...pigDraft,
      id: editingPigId || undefined,
      farmId: farm.id,
      farmName: farm.name || '',
      healthStatus: pigDraft.healthStatus || 'Healthy',
    };
    const res = demo ? await saveDemoPig(payload) : await savePig(payload);
    setSaving(false);
    if (!res.success) return showNotice('Could not save pig', res.error);
    setPigModal(false);
  };

  const onDeleteFarm = (farm) => {
    confirmAction({
      title: 'Delete farm?',
      message: `Remove ${farm.name} and its local pig records?`,
      confirmText: 'Delete',
      destructive: true,
      onConfirm: async () => {
        if (demo) {
          await deleteDemoFarm(farm.id);
        } else {
          await deleteFarm(farm.id);
        }
        if (selectedFarmId === farm.id) setSelectedFarmId(null);
      },
    });
  };

  const onDeletePig = (pig) => {
    confirmAction({
      title: 'Delete pig?',
      message: `Remove pig ${pig.pigId}?`,
      confirmText: 'Delete',
      destructive: true,
      onConfirm: async () => {
        if (demo) {
          await deleteDemoPig(pig.id);
        } else {
          await deletePig(pig.id);
        }
      },
    });
  };

  return (
    <ScreenContainer
      header={
        embedded ? null : (
          <ScreenHeader
            title="Farm Management"
            right={
              <IconButton
                icon="add"
                variant="primary"
                size={20}
                onPress={() => openFarmModal()}
                accessibilityLabel="Register farm"
                style={styles.headerAdd}
              />
            }
          />
        )
      }
    >
      {!user && (
        <Card variant="tinted" padding={12} style={styles.notice}>
          <View style={styles.noticeRow}>
            <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
            <AppText variant="caption" color={colors.primary} style={styles.flex1}>
              On-device records · Sign in to sync
            </AppText>
          </View>
        </Card>
      )}

      {/* Farms Section */}
      <SectionHeader
        title="Farms"
        actionLabel="Add farm"
        onAction={() => openFarmModal()}
      />

      {farms.length === 0 ? (
        <EmptyState
          icon="business-outline"
          title="No farms registered"
          description="Register a farm to track individual pigs and link screening results."
          actionLabel="Register Farm"
          onAction={() => openFarmModal()}
        />
      ) : (
        <>
          <View style={styles.farmChips}>
            {farms.map((farm) => {
              const active = farm.id === selectedFarm?.id;
              return (
                <Pressable
                  key={farm.id}
                  style={[styles.farmChip, active && styles.farmChipActive]}
                  onPress={() => setSelectedFarmId(farm.id)}
                  onLongPress={() => onDeleteFarm(farm)}
                >
                  <AppText
                    variant="label"
                    color={active ? colors.white : colors.text}
                  >
                    {farm.name}
                  </AppText>
                  {!!farm.farmIdentification && (
                    <AppText
                      variant="caption"
                      color={active ? colors.light : colors.textMuted}
                    >
                      {farm.farmIdentification}
                    </AppText>
                  )}
                </Pressable>
              );
            })}
          </View>

          {selectedFarm && (
            <Card style={styles.farmCard} padding={16}>
              <View style={styles.farmHeader}>
                <View style={styles.flex1}>
                  <AppText variant="sectionTitle">{selectedFarm.name}</AppText>
                  <AppText variant="caption" color={colors.textMuted} style={styles.farmMeta}>
                    {[selectedFarm.farmIdentification, selectedFarm.location]
                      .filter(Boolean)
                      .join(' · ') || 'No ID or location recorded'}
                  </AppText>
                </View>
                <View style={styles.farmBtns}>
                  <IconButton
                    icon="create-outline"
                    variant="tinted"
                    size={17}
                    onPress={() => openFarmModal(selectedFarm)}
                    accessibilityLabel="Edit farm"
                    style={styles.smallBtn}
                  />
                  <IconButton
                    icon="trash-outline"
                    variant="danger"
                    size={17}
                    onPress={() => onDeleteFarm(selectedFarm)}
                    accessibilityLabel="Delete farm"
                    style={styles.smallBtn}
                  />
                </View>
              </View>
              {!!selectedFarm.contact && (
                <AppText variant="caption" color={colors.textSecondary} style={styles.farmDetail}>
                  Contact: {selectedFarm.contact}
                </AppText>
              )}
              {!!selectedFarm.notes && (
                <AppText variant="caption" color={colors.textMuted} style={styles.farmDetail}>
                  Notes: {selectedFarm.notes}
                </AppText>
              )}
            </Card>
          )}
        </>
      )}

      {/* Pigs Section */}
      {selectedFarm && (
        <>
          <SectionHeader
            title={`Pigs (${farmPigs.length})`}
            actionLabel="Add pig"
            onAction={() => openPigModal()}
            style={styles.pigsHeader}
          />

          {farmPigs.length === 0 ? (
            <EmptyState
              icon="paw-outline"
              title="No pigs registered"
              description="Add pigs with ID, breed, age, gender, weight, and health status."
              actionLabel="Register Pig"
              onAction={() => openPigModal()}
            />
          ) : (
            <View style={styles.pigList}>
              {farmPigs.map((pig) => {
                const details = [
                  pig.breed,
                  pig.gender,
                  pig.age ? `${pig.age}` : '',
                  pig.weight ? `${pig.weight}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <Card
                    key={pig.id}
                    padding={15}
                    onPress={() => openPigModal(pig)}
                  >
                    <View style={styles.pigHeader}>
                      <View style={styles.flex1}>
                        <AppText variant="cardTitle">Pig {pig.pigId}</AppText>
                        <AppText variant="caption" color={colors.textMuted} style={styles.pigMeta}>
                          {details || 'No details recorded'}
                        </AppText>
                      </View>
                      <StatusChip
                        label={pig.healthStatus || 'Unknown'}
                        tone={healthTone(pig.healthStatus)}
                      />
                    </View>

                    {!!pig.lastScreeningDisease && (
                      <View style={styles.lastScreening}>
                        <Ionicons name="scan-outline" size={14} color={colors.primary} />
                        <AppText variant="caption" color={colors.primary} style={styles.flex1}>
                          Last screening: {pig.lastScreeningDisease}
                          {pig.lastScreeningId ? ` (${pig.lastScreeningId})` : ''}
                        </AppText>
                      </View>
                    )}

                    <View style={styles.pigActions}>
                      <Pressable onPress={() => openPigModal(pig)} hitSlop={8}>
                        <AppText variant="label" color={colors.primary}>Edit</AppText>
                      </Pressable>
                      <Pressable onPress={() => onDeletePig(pig)} hitSlop={8}>
                        <AppText variant="label" color={colors.danger}>Delete</AppText>
                      </Pressable>
                    </View>
                  </Card>
                );
              })}
            </View>
          )}
        </>
      )}

      {/* Farm Form Sheet */}
      <BottomSheet
        visible={farmModal}
        title={editingFarmId ? 'Edit Farm' : 'Register Farm'}
        onClose={() => setFarmModal(false)}
        footer={
          <View style={styles.sheetActions}>
            <Button
              label="Cancel"
              variant="secondary"
              size="md"
              onPress={() => setFarmModal(false)}
              style={styles.flex1}
            />
            <Button
              label={saving ? 'Saving…' : 'Save'}
              size="md"
              onPress={onSaveFarm}
              loading={saving}
              style={styles.flex1}
            />
          </View>
        }
      >
        <FormField
          label="Farm name *"
          value={farmDraft.name}
          onChangeText={(v) => setFarmDraft((d) => ({ ...d, name: v }))}
          placeholder="e.g. Davao Swine Farm"
        />
        <FormField
          label="Farm identification"
          value={farmDraft.farmIdentification}
          onChangeText={(v) => setFarmDraft((d) => ({ ...d, farmIdentification: v }))}
          placeholder="Farm ID / code"
        />
        <FormField
          label="Location"
          value={farmDraft.location}
          onChangeText={(v) => setFarmDraft((d) => ({ ...d, location: v }))}
          placeholder="Barangay, city, province"
        />
        <FormField
          label="Contact"
          value={farmDraft.contact}
          onChangeText={(v) => setFarmDraft((d) => ({ ...d, contact: v }))}
          placeholder="Phone or contact person"
        />
        <FormField
          label="Notes"
          value={farmDraft.notes}
          onChangeText={(v) => setFarmDraft((d) => ({ ...d, notes: v }))}
          placeholder="Optional notes"
          multiline
        />
      </BottomSheet>

      {/* Pig Form Sheet */}
      <BottomSheet
        visible={pigModal}
        title={editingPigId ? 'Edit Pig' : 'Register Pig'}
        onClose={() => setPigModal(false)}
        footer={
          <View style={styles.sheetActions}>
            <Button
              label="Cancel"
              variant="secondary"
              size="md"
              onPress={() => setPigModal(false)}
              style={styles.flex1}
            />
            <Button
              label={saving ? 'Saving…' : 'Save'}
              size="md"
              onPress={onSavePig}
              loading={saving}
              style={styles.flex1}
            />
          </View>
        }
      >
        <FormField
          label="Pig ID *"
          value={pigDraft.pigId}
          onChangeText={(v) => setPigDraft((d) => ({ ...d, pigId: v }))}
          placeholder="e.g. PIG-001"
        />
        <FormField
          label="Breed"
          value={pigDraft.breed}
          onChangeText={(v) => setPigDraft((d) => ({ ...d, breed: v }))}
          placeholder="Breed"
        />
        <FormField
          label="Age"
          value={pigDraft.age}
          onChangeText={(v) => setPigDraft((d) => ({ ...d, age: v }))}
          placeholder="e.g. 3 months"
        />
        <FormField
          label="Gender"
          value={pigDraft.gender}
          onChangeText={(v) => setPigDraft((d) => ({ ...d, gender: v }))}
          placeholder="Male / Female"
        />
        <FormField
          label="Weight"
          value={pigDraft.weight}
          onChangeText={(v) => setPigDraft((d) => ({ ...d, weight: v }))}
          placeholder="e.g. 45 kg"
        />
        <FormField
          label="Health status"
          value={pigDraft.healthStatus}
          onChangeText={(v) => setPigDraft((d) => ({ ...d, healthStatus: v }))}
          placeholder="Healthy / Suspected condition"
        />
        <FormField
          label="Notes"
          value={pigDraft.notes}
          onChangeText={(v) => setPigDraft((d) => ({ ...d, notes: v }))}
          placeholder="Optional notes"
          multiline
        />
        <AppText variant="caption" color={colors.textMuted} style={styles.helper}>
          After screening, linked pig health status updates automatically based on the predicted disease.
        </AppText>
      </BottomSheet>
    </ScreenContainer>
  );
}

const createStyles = (colors) => StyleSheet.create({
  flex1: { flex: 1 },
  headerAdd: { width: 38, height: 38 },
  notice: { marginBottom: 16 },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  farmChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 4,
  },
  farmChip: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  farmChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  farmCard: { marginTop: 12 },
  farmHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  farmMeta: { marginTop: 3 },
  farmBtns: { flexDirection: 'row', gap: 8 },
  smallBtn: { width: 36, height: 36, borderRadius: radius.sm },
  farmDetail: { marginTop: 8 },
  pigsHeader: { marginTop: 24 },
  pigList: { gap: 10 },
  pigHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  pigMeta: { marginTop: 3 },
  lastScreening: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.lightAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pigActions: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: 'row',
    gap: 20,
  },
  tipCard: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: colors.warningBg,
    borderRadius: radius.md,
    padding: 13,
  },
  sheetActions: { flexDirection: 'row', gap: 10 },
  helper: { marginTop: 12 },
});
