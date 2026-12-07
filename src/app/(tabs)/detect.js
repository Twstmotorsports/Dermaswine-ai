import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  Platform,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  Accordion,
  AppText,
  Button,
  Card,
  LoadingOverlay,
} from '../../components/ui';
import { radius, spacing } from '../../theme';
import { useAppTheme } from '../../services/themeMode';
import {
  detect,
  getRecommendations,
  getRecommendationSnapshot,
} from '../../services/YOLOService';
import {
  getCurrentUser,
  historyBackend,
  subscribeToAuth,
  subscribeToFarms,
  subscribeToPigs,
  saveScreeningRecord,
} from '../../services/FirebaseService';
import {
  hasConsent,
  giveConsent,
  revokeConsent,
} from '../../services/consent';
import {
  isDemoMode,
  subscribeToDemoMode,
  subscribeToDemoFarms,
  subscribeToDemoPigs,
  runDemoDetection,
  saveDemoScreening,
} from '../../services/demoMode';
import { confirmAction, showNotice } from '../../utils/dialog';
import { SAMPLE_PHOTOS } from '../../data/samplePhotos';
import InvalidSampleModal from '../../components/InvalidSampleModal';
import SubjectVerificationModal from '../../components/SubjectVerificationModal';
import UnsupportedConditionModal from '../../components/UnsupportedConditionModal';
import { validateImageInput } from '../../services/sampleValidator';
import {
  OUTCOME,
  ScanError,
  newCaptureSessionId,
  newImageId,
  toStoredScan,
} from '../../services/scanResult';

const AGE_GROUPS = ['Piglet', 'Weaner', 'Grower', 'Finisher', 'Sow / Boar'];
const BEHAVIOR_SIGNS = [
  'Itching / Rubbing',
  'Crusting / Scabs',
  'Redness',
  'Greasy skin',
  'Lethargy',
];

const COMPACT_CONSENT_POINTS = [
  'Images are used only for swine skin disease screening.',
  'Capture close-up swine skin only. No human faces.',
  'Images and results are saved with an alphanumeric record ID.',
  'Results are preliminary and are not a veterinary diagnosis.',
  'You can delete records or withdraw consent at any time.',
];

const pickRandomSample = () =>
  SAMPLE_PHOTOS[Math.floor(Math.random() * SAMPLE_PHOTOS.length)];

function UploadPhotoSvg({ primary, accent, surface }) {
  if (Platform.OS === 'web') {
    return (
      <svg width="44" height="44" viewBox="0 0 48 48" fill="none">
        <rect
          x="7"
          y="12"
          width="26"
          height="22"
          rx="5"
          stroke={accent}
          strokeWidth="2.2"
          strokeOpacity="0.45"
          transform="rotate(-7 7 12)"
        />
        <rect
          x="11"
          y="13"
          width="28"
          height="24"
          rx="5.5"
          fill={surface}
          stroke={primary}
          strokeWidth="2.4"
        />
        <path
          d="M12.5 32.5L20.5 24.5L26 29.5L31 25L37.5 31.5"
          stroke={primary}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="20" r="2.4" fill={accent} />
        <circle cx="37" cy="13" r="7.5" fill={primary} />
        <path
          d="M37 16.2V9.8M37 9.8L34.2 12.6M37 9.8L39.8 12.6"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="image-outline" size={34} color={primary} />
      <View
        style={{
          position: 'absolute',
          top: 2,
          right: 2,
          width: 17,
          height: 17,
          borderRadius: 9,
          backgroundColor: accent,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1.5,
          borderColor: surface,
        }}
      >
        <Ionicons name="arrow-up" size={10} color="#FFFFFF" />
      </View>
    </View>
  );
}

function LiveCameraSvg({ primary, accent, surface }) {
  if (Platform.OS === 'web') {
    return (
      <svg width="44" height="44" viewBox="0 0 48 48" fill="none">
        <path
          d="M7 13V9.5C7 8.1 8.1 7 9.5 7H13M35 7H38.5C39.9 7 41 8.1 41 9.5V13M41 35V38.5C41 39.9 39.9 41 38.5 41H35M13 41H9.5C8.1 41 7 39.9 7 38.5V35"
          stroke={accent}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />
        <path
          d="M12 19.5C12 17.6 13.6 16 15.5 16H18.2L19.9 13.4C20.4 12.7 21.1 12.3 22 12.3H26C26.9 12.3 27.6 12.7 28.1 13.4L29.8 16H32.5C34.4 16 36 17.6 36 19.5V31.5C36 33.4 34.4 35 32.5 35H15.5C13.6 35 12 33.4 12 31.5V19.5Z"
          fill={primary}
        />
        <circle cx="24" cy="25.5" r="6" fill={surface} />
        <circle cx="24" cy="25.5" r="3.4" fill={primary} />
        <circle cx="25.4" cy="24.1" r="1.1" fill="#FFFFFF" />
        <circle cx="31.5" cy="20" r="1.6" fill={accent} />
      </svg>
    );
  }
  return (
    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="scan-outline" size={40} color={accent} style={{ opacity: 0.7 }} />
      <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="camera" size={22} color={primary} />
      </View>
    </View>
  );
}

export default function Detect() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [consented, setConsented] = useState(hasConsent());
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState(getCurrentUser());
  const [demo, setDemo] = useState(isDemoMode());
  const [farms, setFarms] = useState([]);
  const [pigs, setPigs] = useState([]);
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [selectedPigDocId, setSelectedPigDocId] = useState('');
  const [ageGroup, setAgeGroup] = useState('');
  const [selectedSigns, setSelectedSigns] = useState([]);
  const [invalidSample, setInvalidSample] = useState(null);
  const [subjectPrompt, setSubjectPrompt] = useState(null);
  const [unsupportedPrompt, setUnsupportedPrompt] = useState(null);
  // One analysis at a time: guards against double taps / duplicate requests.
  const analyzingRef = useRef(false);
  const captureSessionRef = useRef(newCaptureSessionId());

  useFocusEffect(
    useCallback(() => {
      setConsented(hasConsent());
    }, [])
  );

  useEffect(() => subscribeToDemoMode(setDemo), []);

  useEffect(() => {
    let unsubFarms = () => {};
    let unsubPigs = () => {};

    if (demo) {
      unsubFarms = subscribeToDemoFarms((nextFarms) => {
        setFarms(nextFarms);
        setSelectedFarmId((prev) =>
          nextFarms.some((f) => f.id === prev) ? prev : ''
        );
      });
      unsubPigs = subscribeToDemoPigs((nextPigs) => {
        setPigs(nextPigs);
        setSelectedPigDocId((prev) =>
          nextPigs.some((p) => p.id === prev) ? prev : ''
        );
      });
      return () => {
        unsubFarms();
        unsubPigs();
      };
    }

    const unsubAuth = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      unsubFarms();
      unsubPigs();
      setSelectedFarmId('');
      setSelectedPigDocId('');
      unsubFarms = subscribeToFarms(setFarms);
      unsubPigs = subscribeToPigs(setPigs);
    });

    return () => {
      unsubAuth?.();
      unsubFarms?.();
      unsubPigs?.();
    };
  }, [demo]);

  const farmPigs = useMemo(
    () => pigs.filter((p) => !selectedFarmId || p.farmId === selectedFarmId),
    [pigs, selectedFarmId]
  );

  const selectedFarm = useMemo(
    () => farms.find((f) => f.id === selectedFarmId) || null,
    [farms, selectedFarmId]
  );
  const selectedPig = useMemo(
    () => pigs.find((p) => p.id === selectedPigDocId) || null,
    [pigs, selectedPigDocId]
  );

  const acceptConsent = () => {
    if (!checked) {
      showNotice(
        'Consent required',
        'Please confirm that you understand how images and results are used.'
      );
      return;
    }
    giveConsent();
    setConsented(true);
  };

  const toggleSign = (sign) => {
    setSelectedSigns((prev) =>
      prev.includes(sign) ? prev.filter((s) => s !== sign) : [...prev, sign]
    );
  };

  const fieldNotes = useMemo(() => {
    const parts = [];
    if (ageGroup) parts.push(`Age: ${ageGroup}`);
    if (selectedSigns.length > 0) parts.push(`Signs: ${selectedSigns.join(', ')}`);
    return parts.join(' | ');
  }, [ageGroup, selectedSigns]);

  const analyze = async (uri = '', meta = {}) => {
    if (analyzingRef.current) return;
    if (!demo) {
      const preCheck = validateImageInput({
        uri,
        width: meta.width || 0,
        height: meta.height || 0,
        fileSize: meta.fileSize || 0,
      });
      if (!preCheck.valid) {
        setInvalidSample({
          imageUri: uri,
          reason: preCheck.reason,
        });
        return;
      }
    }

    analyzingRef.current = true;
    setBusy(true);
    try {
      const imageId = newImageId();
      const result = demo
        ? await runDemoDetection()
        : await detect(uri, {
            imageId,
            pigId: selectedPig?.pigId || '',
            captureSessionId: captureSessionRef.current,
          });

      // The backend decision is final: no client-side re-classification.
      const isInconclusive = result.outcome === OUTCOME.INCONCLUSIVE;
      const info = getRecommendations(result.label);
      const stored = demo || !result.outcome
        ? {}
        : toStoredScan(result, { captureSessionId: captureSessionRef.current, imageId });

      const payload = {
        ...stored,
        imageUri: uri,
        predictedDisease: result.label,
        diseaseTitle: isInconclusive ? 'Inconclusive' : info.title,
        confidence: result.confidence,
        alternatives: result.alternatives || [],
        recommendation: isInconclusive ? null : getRecommendationSnapshot(result.label),
        screeningStatus: demo ? 'Demo' : 'Completed',
        imageSource: demo ? 'demo' : 'uploaded',
        farmId: selectedFarm?.id || '',
        farmName: selectedFarm?.name || '',
        farmIdentification: selectedFarm?.farmIdentification || '',
        pigDocId: selectedPig?.id || '',
        pigId: selectedPig?.pigId || '',
        notes: fieldNotes,
        userDisplayName: getCurrentUser()?.displayName || '',
        userEmail: getCurrentUser()?.email || '',
      };

      const saved = demo
        ? await saveDemoScreening(payload)
        : await saveScreeningRecord(payload);

      if (!saved?.success) throw new Error(saved?.error || 'Could not save the screening.');

      router.push({
        pathname: '/Results',
        params: {
          imageUri: saved.screening?.imageUri || uri,
          disease: result.label,
          outcome: result.outcome || '',
          confidence: String(result.confidence),
          classScores: result.classScores ? JSON.stringify(result.classScores) : '',
          topDiseaseScore: result.topDiseaseScore != null ? String(result.topDiseaseScore) : '',
          secondDiseaseScore: result.secondDiseaseScore != null ? String(result.secondDiseaseScore) : '',
          ambiguityGap: result.ambiguityGap != null ? String(result.ambiguityGap) : '',
          imageQualityStatus: result.imageQuality?.status || '',
          subjectCheckStatus: result.subjectCheckStatus || '',
          processingTimeMs: result.processingTimeMs != null ? String(result.processingTimeMs) : '',
          thresholds: result.thresholds ? JSON.stringify(result.thresholds) : '',
          retake: JSON.stringify(result.retakeInstructions || []),
          reasons: JSON.stringify(result.uncertaintyReasons || []),
          modelVersion: result.modelVersion || '',
          policyVersion: result.policyVersion || '',
          box: result.bbox ? JSON.stringify(result.bbox) : '',
          farmName: selectedFarm?.name || '',
          pigId: selectedPig?.pigId || '',
          screeningId: saved?.screening?.screeningId || '',
          notes: fieldNotes,
        },
      });
    } catch (error) {
      if (error instanceof ScanError && error.kind === 'subject_uncertain') {
        setSubjectPrompt({ imageUri: uri, meta, reason: error.message });
        return;
      }
      if (error instanceof ScanError && error.kind === 'unsupported_condition') {
        setUnsupportedPrompt({ imageUri: uri, reason: error.message });
        return;
      }
      if (error instanceof ScanError && error.kind === 'rejected') {
        // Technically unusable input: explained with retake guidance, not saved.
        setInvalidSample({
          imageUri: uri,
          reason: error.message,
          retake: error.retakeInstructions,
        });
        return;
      }
      const transient = error instanceof ScanError &&
        ['network', 'timeout', 'server'].includes(error.kind);
      if (transient) {
        confirmAction({
          title: 'Analysis failed',
          message: error.message,
          confirmText: 'Try again',
          cancelText: 'Cancel',
          onConfirm: () => analyze(uri, meta),
        });
      } else {
        showNotice('Analysis failed', error?.message || 'Could not analyze the image.');
      }
    } finally {
      analyzingRef.current = false;
      setBusy(false);
    }
  };

  const runSampleScan = async (sampleItem = null) => {
    setBusy(true);
    try {
      const picked = sampleItem || pickRandomSample();
      const base = await runDemoDetection();
      const label = picked?.key || base.label;
      const confidence = picked?.confidence || base.confidence;
      const sampleImg = picked?.imageUri || '';
      const otherLabels = ['healthy', 'exudative_epidermitis', 'sarcoptic_mange', 'swine_pox'].filter(
        (k) => k !== label
      );
      const rest = Math.max(0.02, 1 - confidence);
      const alt1 = Math.round(rest * 0.6 * 100) / 100;
      const alt2 = Math.max(0.01, Math.round((rest - alt1) * 100) / 100);
      const alternatives = [
        { label: otherLabels[0], confidence: alt1 },
        { label: otherLabels[1], confidence: alt2 },
      ];

      const info = getRecommendations(label);
      const payload = {
        imageUri: sampleImg,
        annotatedImageUrl: sampleImg,
        predictedDisease: label,
        diseaseTitle: info.title,
        confidence,
        alternatives,
        recommendation: getRecommendationSnapshot(label),
        screeningStatus: 'Demo',
        imageSource: 'sample',
        farmId: selectedFarm?.id || '',
        farmName: selectedFarm?.name || '',
        farmIdentification: selectedFarm?.farmIdentification || '',
        pigDocId: selectedPig?.id || '',
        pigId: selectedPig?.pigId || '',
        notes: fieldNotes,
        userDisplayName: getCurrentUser()?.displayName || '',
        userEmail: getCurrentUser()?.email || '',
      };

      const saved = await saveDemoScreening(payload);

      router.push({
        pathname: '/Results',
        params: {
          imageUri: sampleImg,
          annotatedImageUrl: sampleImg,
          disease: label,
          confidence: String(confidence),
          farmName: selectedFarm?.name || '',
          pigId: selectedPig?.pigId || '',
          screeningId: saved?.screening?.screeningId || 'DEMO-SAMPLE',
          notes: fieldNotes,
          box: picked?.box ? JSON.stringify(picked.box) : '',
        },
      });
    } catch (error) {
      showNotice('Sample scan failed', error?.message || 'Could not run sample scan.');
    } finally {
      setBusy(false);
    }
  };

  const uploadPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        // No crop/edit step and no re-compression: the model needs the original framing.
        allowsEditing: false,
        quality: 1,
      });
      if (!result.canceled && result.assets?.length) {
        const asset = result.assets[0];
        await analyze(asset.uri, {
          width: asset.width || 0,
          height: asset.height || 0,
          fileSize: asset.fileSize || 0,
        });
      }
    } catch (error) {
      showNotice('Upload failed', error?.message || 'Could not open image library.');
    }
  };

  const openCamera = () => {
    router.push({
      pathname: '/Camera',
      params: {
        farmId: selectedFarm?.id || '',
        farmName: selectedFarm?.name || '',
        farmIdentification: selectedFarm?.farmIdentification || '',
        pigDocId: selectedPig?.id || '',
        pigId: selectedPig?.pigId || '',
      },
    });
  };

  if (!consented) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.consentHeader}>
          <View style={styles.consentIcon}>
            <Ionicons name="shield-checkmark-outline" size={26} color={colors.primary} />
          </View>
          <AppText variant="pageTitle" align="center" style={styles.consentTitle}>
            Screening Consent
          </AppText>
          <AppText
            variant="supporting"
            color={colors.textMuted}
            align="center"
            style={styles.consentSub}
          >
            RA 10173 compliant · Capture close-up swine skin only (no human faces).
          </AppText>
        </View>

        <Card style={styles.consentCard} padding={14}>
          {COMPACT_CONSENT_POINTS.map((point) => (
            <View key={point} style={styles.consentPoint}>
              <Ionicons name="checkmark" size={16} color={colors.healthy} style={styles.pointIcon} />
              <AppText variant="caption" color={colors.textSecondary} style={styles.pointText}>
                {point}
              </AppText>
            </View>
          ))}
        </Card>

        <Pressable
          style={styles.checkRow}
          onPress={() => setChecked((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
        >
          <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
            {checked ? <Ionicons name="checkmark" size={15} color={colors.white} /> : null}
          </View>
          <AppText variant="supporting" color={colors.text} style={styles.checkText}>
            I understand and consent to image capture, analysis, and storage for
            swine skin disease screening.
          </AppText>
        </Pressable>

        <Button
          label="I Agree & Continue"
          onPress={acceptConsent}
          disabled={!checked}
          style={styles.consentBtn}
        />

        <AppText variant="caption" color={colors.textMuted} align="center" style={styles.footnote}>
          You can withdraw consent at any time from this screen.
        </AppText>
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          <AppText variant="pageTitle" style={styles.pageTitle} numberOfLines={1}>
            New Screening
          </AppText>
          <Pressable
            onPress={() => {
              revokeConsent();
              setConsented(false);
              setChecked(false);
            }}
            hitSlop={8}
            accessibilityRole="button"
            style={styles.consentPill}
          >
            <Ionicons name="shield-checkmark" size={13} color={colors.primary} />
            <AppText variant="label" color={colors.danger} style={styles.withdrawText}>
              Withdraw
            </AppText>
          </Pressable>
        </View>

        {/* Clear 3-Step Screening Flow Indicator */}
        <View style={styles.stepStrip}>
          <View style={styles.stepItem}>
            <Ionicons name="checkmark-circle" size={15} color={colors.healthy} />
            <AppText variant="caption" color={colors.primary}>
              1. Consent
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={13} color={colors.textSoft} />
          <View style={styles.stepItem}>
            <View style={[styles.stepNum, (selectedFarm || fieldNotes) && styles.stepNumDone]}>
              <AppText variant="label" color={colors.white} style={styles.stepNumText}>
                2
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              Context
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={13} color={colors.textSoft} />
          <View style={styles.stepItem}>
            <View style={styles.stepNum}>
              <AppText variant="label" color={colors.white} style={styles.stepNumText}>
                3
              </AppText>
            </View>
            <AppText variant="caption" color={colors.text}>
              Capture
            </AppText>
          </View>
        </View>

        <View style={styles.notice}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.warning} />
          <AppText variant="caption" color={colors.warningText} style={styles.noticeText}>
            Preliminary screening only. Confirm with a licensed veterinarian.
          </AppText>
        </View>

        {selectedPig ? (
          <Card variant="tinted" padding={12} style={styles.linkedBanner}>
            <View style={styles.linkedRow}>
              <View style={[styles.linkedIcon, { backgroundColor: colors.surface }]}>
                <Ionicons name="location-outline" size={17} color={colors.primary} />
              </View>
              <View style={styles.flex1}>
                <AppText variant="caption" color={colors.textMuted}>
                  Linked to
                </AppText>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {[selectedFarm?.name, `Pig ${selectedPig.pigId}`].filter(Boolean).join(' · ')}
                </AppText>
              </View>
            </View>
          </Card>
        ) : null}

        {/* Optional Farm & Pig Context */}
        <Card style={styles.contextCard} padding={16}>
          <View style={styles.contextHeader}>
            <View style={styles.contextHeaderLeft}>
              <Ionicons name="leaf-outline" size={17} color={colors.primary} />
              <AppText variant="cardTitle">Link Farm & Pig</AppText>
            </View>
            <AppText variant="caption" color={colors.textMuted}>
              Optional
            </AppText>
          </View>

          {selectedFarm || selectedPig ? (
            <View style={styles.selectedSummary}>
              <Ionicons name="checkmark-circle" size={15} color={colors.healthy} />
              <AppText variant="caption" color={colors.primary} numberOfLines={1} style={styles.flex1}>
                {[selectedFarm?.name, selectedPig ? `Pig ${selectedPig.pigId}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
          ) : null}

          {farms.length === 0 ? (
            <Button
              label="Register Farm & Pigs"
              variant="secondary"
              size="md"
              iconRight="chevron-forward"
              onPress={() => router.push('/FarmManagement')}
              style={styles.registerBtn}
            />
          ) : (
            <>
              <View style={styles.wrapChips}>
                <Pressable
                  style={[styles.chip, !selectedFarmId && styles.chipActive]}
                  onPress={() => {
                    setSelectedFarmId('');
                    setSelectedPigDocId('');
                  }}
                >
                  <AppText
                    variant="label"
                    color={!selectedFarmId ? colors.white : colors.text}
                  >
                    No farm
                  </AppText>
                </Pressable>
                {farms.map((farm) => {
                  const active = selectedFarmId === farm.id;
                  return (
                    <Pressable
                      key={farm.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setSelectedFarmId(farm.id);
                        setSelectedPigDocId('');
                      }}
                    >
                      <AppText
                        variant="label"
                        color={active ? colors.white : colors.text}
                      >
                        {farm.name}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {selectedFarmId ? (
                <View style={styles.wrapChips}>
                  <Pressable
                    style={[styles.chip, !selectedPigDocId && styles.chipActive]}
                    onPress={() => setSelectedPigDocId('')}
                  >
                    <AppText
                      variant="label"
                      color={!selectedPigDocId ? colors.white : colors.text}
                    >
                      No pig
                    </AppText>
                  </Pressable>
                  {farmPigs.map((pig) => {
                    const active = selectedPigDocId === pig.id;
                    return (
                      <Pressable
                        key={pig.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setSelectedPigDocId(pig.id)}
                      >
                        <AppText
                          variant="label"
                          color={active ? colors.white : colors.text}
                        >
                          {pig.pigId}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </>
          )}
        </Card>

        {/* Try a sample photo (3rd capture method) */}
        <Card style={styles.sampleCard} padding={14}>
          <View style={styles.contextHeader}>
            <AppText variant="cardTitle">Try a sample</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              Tap to scan
            </AppText>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sampleRow}
          >
            {SAMPLE_PHOTOS.map((item) => (
              <Pressable
                key={item.id}
                disabled={busy}
                onPress={() => runSampleScan(item)}
                style={({ pressed }) => [
                  styles.sampleTile,
                  { borderColor: colors.border },
                  pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Try sample: ${item.label}`}
              >
                <Image
                  source={{ uri: item.imageUri }}
                  style={styles.sampleThumb}
                  resizeMode="cover"
                />
              </Pressable>
            ))}
          </ScrollView>
        </Card>

        {demo && (
          <Button
            label="Run Sample Demo Scan"
            icon="flask-outline"
            variant="secondary"
            onPress={() => runSampleScan()}
            disabled={busy}
            style={styles.demoScanBtn}
          />
        )}

        {/* Optional Field Metadata (Age Group & Behavioral Signs) */}
        <Accordion
          title={fieldNotes ? 'Field Notes (Added)' : 'Field Notes (Optional)'}
          icon="clipboard-outline"
          compact
          style={styles.fieldNotesCard}
        >
          <AppText variant="label" color={colors.textMuted}>
            Age group
          </AppText>
          <View style={styles.wrapChips}>
            {AGE_GROUPS.map((group) => {
              const active = ageGroup === group;
              return (
                <Pressable
                  key={group}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setAgeGroup(active ? '' : group)}
                >
                  <AppText
                    variant="label"
                    color={active ? colors.white : colors.text}
                  >
                    {group}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <AppText variant="label" color={colors.textMuted} style={styles.signsLabel}>
            Observed signs
          </AppText>
          <View style={styles.wrapChips}>
            {BEHAVIOR_SIGNS.map((sign) => {
              const active = selectedSigns.includes(sign);
              return (
                <Pressable
                  key={sign}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => toggleSign(sign)}
                >
                  <AppText
                    variant="label"
                    color={active ? colors.white : colors.text}
                  >
                    {sign}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Accordion>

        {/* Primary Screening Methods */}
        <View style={styles.methodGrid}>
          <Card
            style={styles.methodCard}
            padding={18}
            onPress={busy ? undefined : uploadPhoto}
            accessibilityLabel="Upload Photo"
          >
            <UploadPhotoSvg
              primary={colors.primary}
              accent={colors.accent}
              surface={colors.surface}
            />
            <AppText variant="cardTitle" align="center" style={styles.methodTitle}>
              Upload Photo
            </AppText>
          </Card>

          <Card
            style={[
              styles.methodCard,
              {
                backgroundColor: colors.primary,
                borderColor: colors.primary,
              },
            ]}
            padding={18}
            onPress={busy ? undefined : openCamera}
            accessibilityLabel="Open Live Camera"
          >
            <LiveCameraSvg
              primary={colors.white}
              accent="#E8C7A8"
              surface={colors.primary}
            />
            <AppText
              variant="cardTitle"
              color={colors.white}
              align="center"
              style={styles.methodTitle}
            >
              Live Camera
            </AppText>
          </Card>
        </View>

        {!user && (
          <Card
            variant="tinted"
            padding={13}
            style={styles.guestCard}
            onPress={() => router.push('/Auth')}
          >
            <View style={styles.guestRow}>
              <Ionicons name="cloud-upload-outline" size={17} color={colors.primary} />
              <AppText variant="caption" color={colors.primary} style={styles.flex1}>
                {historyBackend === 'local'
                  ? 'Guest mode · Sign in to sync across devices'
                  : 'Guest mode · Sign in to save to your account'}
              </AppText>
              <Ionicons name="chevron-forward" size={16} color={colors.primary} />
            </View>
          </Card>
        )}
      </ScrollView>

      <LoadingOverlay
        visible={busy}
        title="Analyzing image…"
        subtitle="Checking image quality & running skin screening"
      />

      <InvalidSampleModal
        visible={Boolean(invalidSample)}
        imageUri={invalidSample?.imageUri || ''}
        reason={invalidSample?.reason}
        retakeInstructions={invalidSample?.retake || ''}
        onTryAnother={() => {
          setInvalidSample(null);
          uploadPhoto();
        }}
        onOpenCamera={() => {
          setInvalidSample(null);
          openCamera();
        }}
        onClose={() => setInvalidSample(null)}
      />

      <SubjectVerificationModal
        visible={Boolean(subjectPrompt)}
        imageUri={subjectPrompt?.imageUri || ''}
        reason={subjectPrompt?.reason}
        onConfirmPig={() => {
          const pending = subjectPrompt;
          setSubjectPrompt(null);
          if (pending?.imageUri) {
            void analyze(pending.imageUri, { ...(pending.meta || {}), subjectConfirmed: true });
          }
        }}
        onTryAnother={() => {
          setSubjectPrompt(null);
          uploadPhoto();
        }}
        onClose={() => setSubjectPrompt(null)}
      />

      <UnsupportedConditionModal
        visible={Boolean(unsupportedPrompt)}
        imageUri={unsupportedPrompt?.imageUri || ''}
        reason={unsupportedPrompt?.reason}
        onTryAnother={() => {
          setUnsupportedPrompt(null);
          uploadPhoto();
        }}
        onClose={() => setUnsupportedPrompt(null)}
      />
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    paddingBottom: 32,
  },
  flex1: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 12,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepNum: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumDone: {
    backgroundColor: colors.healthy,
  },
  stepNumText: {
    fontSize: 10.5,
  },
  fieldNotesCard: {
    marginTop: 4,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  signsLabel: {
    marginTop: 14,
  },
  pageTitle: {
    flex: 1,
  },
  consentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.light,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  withdrawText: {
    marginLeft: 4,
    fontSize: 11.5,
  },
  methodGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  linkedBanner: {
    marginTop: 12,
  },
  linkedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  linkedIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodTitle: {
    marginTop: 10,
    fontSize: 15.5,
    textAlign: 'center',
  },
  demoScanBtn: {
    marginTop: 12,
  },
  sampleCard: {
    marginTop: 12,
  },
  sampleRow: {
    gap: 10,
    paddingTop: 12,
  },
  sampleTile: {
    width: 84,
    height: 84,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sampleThumb: {
    width: '100%',
    height: '100%',
  },
  contextCard: {
    marginTop: 16,
  },
  contextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contextHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contextHint: {
    marginTop: 6,
  },
  selectedSummary: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.lightAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  registerBtn: {
    marginTop: 12,
  },
  chipsRow: {
    gap: 8,
    paddingTop: 12,
  },
  chip: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  guestCard: {
    marginTop: 14,
  },
  guestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    backgroundColor: colors.warningBg,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  consentHeader: {
    alignItems: 'center',
    marginTop: 0,
  },
  consentIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consentTitle: {
    marginTop: 10,
  },
  consentSub: {
    marginTop: 4,
    maxWidth: 310,
  },
  consentCard: {
    marginTop: 12,
    gap: 8,
  },
  consentPoint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  pointIcon: {
    marginTop: 1,
  },
  pointText: {
    flex: 1,
    lineHeight: 18,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 12,
    gap: 10,
    minHeight: 44,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkText: {
    flex: 1,
  },
  consentBtn: {
    marginTop: 14,
  },
  footnote: {
    marginTop: 12,
  },
});
