import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Image,
  AppState,
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import {
  AppText,
  Button,
  Card,
  IconButton,
  StatusChip,
} from '../../components/ui';
import {
  detect,
  getRecommendations,
  getRecommendationSnapshot,
} from '../../services/YOLOService';
import {
  getCurrentUser,
  historyBackend,
  saveScreeningRecord,
} from '../../services/FirebaseService';
import { hasConsent, giveConsent, CONSENT_POINTS } from '../../services/consent';
import {
  isDemoMode,
  subscribeToDemoMode,
  runDemoDetection,
  saveDemoScreening,
} from '../../services/demoMode';
import { confirmAction, showNotice } from '../../utils/dialog';
import { colors, radius, shadow } from '../../theme';
import {
  OUTCOME,
  ScanError,
  newCaptureSessionId,
  toStoredScan,
} from '../../services/scanResult';

const SCAN_INTERVAL_MS = 3000;
// High capture quality: heavy JPEG compression (previously 0.4) degrades the lesion texture the model relies on.
const CAPTURE_QUALITY = 0.95;
const MAX_CONSECUTIVE_FAILURES = 3;

const friendlyScanError = (error) => {
  if (error instanceof ScanError && error.kind === 'rejected') {
    return [error.message, error.retakeInstructions].filter(Boolean).join(' ');
  }
  if (error instanceof ScanError && ['network', 'timeout', 'server'].includes(error.kind)) {
    return error.message;
  }
  return String(error?.message || 'Scan failed. Try again.');
};

const formatTime = (value) => {
  if (!value) return '';
  try {
    return new Date(value).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
};

export default function CameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const linkedFarmId = String(params.farmId || '').trim();
  const linkedFarmName = String(params.farmName || '').trim();
  const linkedFarmIdentification = String(params.farmIdentification || '').trim();
  const linkedPigDocId = String(params.pigDocId || '').trim();
  const linkedPigId = String(params.pigId || '').trim();

  const isFocused = useIsFocused();
  const cameraRef = useRef(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [demo, setDemo] = useState(isDemoMode());
  const [consented, setConsented] = useState(hasConsent());

  useEffect(() => subscribeToDemoMode(setDemo), []);
  const [checked, setChecked] = useState(false);
  const [facing, setFacing] = useState('back');
  const [cameraReady, setCameraReady] = useState(false);
  const [autoScan, setAutoScan] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [savedCapture, setSavedCapture] = useState(null);
  const [saving, setSaving] = useState(false);
  const [scanNote, setScanNote] = useState('Starting camera...');

  const autoScanRef = useRef(true);
  const cameraReadyRef = useRef(false);
  const analyzingRef = useRef(false);
  const focusedRef = useRef(false);
  const mountedRef = useRef(true);
  const savingRef = useRef(false);
  const previewIdRef = useRef(0);
  const previewRef = useRef(null);
  const failuresRef = useRef(0);
  const captureSessionRef = useRef(newCaptureSessionId());
  const appActiveRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      appActiveRef.current = nextState === 'active';
      if (nextState !== 'active') {
        setScanNote('Auto-scan pauses while the app is in the background.');
      } else {
        setScanNote(
          autoScanRef.current
            ? cameraReadyRef.current
              ? null
              : 'Starting camera...'
            : 'Auto-scan paused.'
        );
      }
    });
    return () => subscription.remove();
  }, []);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const scanFrame = useCallback(async () => {
    if (!focusedRef.current || !autoScanRef.current || !appActiveRef.current) return;
    if (analyzingRef.current) return;
    // A result is on screen: do not issue further requests or replace it underneath the user.
    if (previewRef.current) return;

    if (demo) {
      analyzingRef.current = true;
      if (mountedRef.current) setAnalyzing(true);
      try {
        const result = await runDemoDetection();
        if (!mountedRef.current || !focusedRef.current) return;
        previewIdRef.current += 1;
        const demoPreview = {
          id: previewIdRef.current,
          uri: '',
          result,
          capturedAt: Date.now(),
        };
        previewRef.current = demoPreview;
        setPreview(demoPreview);
        setScanNote('Demo mode · Simulated detection');
      } finally {
        analyzingRef.current = false;
        if (mountedRef.current) setAnalyzing(false);
      }
      return;
    }

    if (!cameraReadyRef.current) return;
    const camera = cameraRef.current;
    if (!camera) return;

    analyzingRef.current = true;
    if (mountedRef.current) setAnalyzing(true);

    try {
      const photo = await camera.takePictureAsync({
        quality: CAPTURE_QUALITY,
        exif: false,
        shutterSound: false,
        skipProcessing: false,
      });
      if (!photo?.uri) throw new Error('The camera did not return an image.');

      const imageId = `img-${Date.now().toString(36)}`;
      const result = await detect(photo.uri, {
        imageId,
        pigId: linkedPigId,
        captureSessionId: captureSessionRef.current,
      });
      failuresRef.current = 0;
      if (!mountedRef.current || !focusedRef.current) return;

      // The backend decision is shown as-is (possible disease / no visible signs / inconclusive).
      previewIdRef.current += 1;
      const nextPreview = {
        id: previewIdRef.current,
        imageId,
        uri: photo.uri,
        result,
        capturedAt: Date.now(),
      };
      previewRef.current = nextPreview;
      setPreview(nextPreview);
      setScanNote(null);
    } catch (error) {
      if (!mountedRef.current || !focusedRef.current) return;
      const rejected = error instanceof ScanError && error.kind === 'rejected';
      if (!rejected) failuresRef.current += 1;
      if (failuresRef.current >= MAX_CONSECUTIVE_FAILURES) {
        // Stop hammering an unreachable service; the user can resume manually.
        autoScanRef.current = false;
        setAutoScan(false);
        failuresRef.current = 0;
        setScanNote(`${friendlyScanError(error)} Auto-scan paused - tap Resume to retry.`);
      } else {
        setScanNote(friendlyScanError(error));
      }
    } finally {
      analyzingRef.current = false;
      if (mountedRef.current) setAnalyzing(false);
    }
  }, [demo, linkedPigId]);

  useFocusEffect(
    useCallback(() => {
      setConsented(hasConsent());
      focusedRef.current = true;
      setScanNote((current) =>
        autoScanRef.current ? current || 'Starting camera...' : 'Auto-scan paused.'
      );

      let cancelled = false;
      let timer;

      const tick = async () => {
        if (cancelled) return;
        await scanFrame();
        if (!cancelled) {
          timer = setTimeout(tick, SCAN_INTERVAL_MS);
        }
      };

      timer = setTimeout(tick, 800);

      return () => {
        cancelled = true;
        focusedRef.current = false;
        cameraReadyRef.current = false;
        clearTimeout(timer);
        if (mountedRef.current) {
          setCameraReady(false);
          setAnalyzing(false);
        }
      };
    }, [scanFrame])
  );

  const handleCameraReady = () => {
    cameraReadyRef.current = true;
    setCameraReady(true);
    setScanNote(autoScanRef.current ? null : 'Auto-scan paused.');
  };

  const handleCameraError = (event) => {
    cameraReadyRef.current = false;
    setCameraReady(false);
    setScanNote(event?.message || 'The camera could not start.');
  };

  const toggleFacing = () => {
    cameraReadyRef.current = false;
    setCameraReady(false);
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
    setScanNote('Switching camera...');
  };

  const toggleAutoScan = () => {
    const next = !autoScanRef.current;
    autoScanRef.current = next;
    setAutoScan(next);
    setScanNote(
      next
        ? cameraReadyRef.current
          ? null
          : 'Starting camera...'
        : 'Auto-scan paused.'
    );
  };

  const saveCurrentResult = async ({ silent = false } = {}) => {
    if (!preview || savingRef.current) return false;
    if (savedCapture?.previewId === preview.id) return savedCapture;

    if (!getCurrentUser() && historyBackend !== 'local') {
      if (!silent) {
        confirmAction({
          title: 'Sign in to save',
          message: 'Create an account or sign in to store this result in your history.',
          confirmText: 'Sign in',
          cancelText: 'Not now',
          onConfirm: () => router.push('/Auth'),
        });
      }
      return false;
    }

    const current = preview;
    savingRef.current = true;
    setSaving(true);

    try {
      const info = getRecommendations(current.result.label);
      const isInconclusive = current.result.outcome === OUTCOME.INCONCLUSIVE;
      const stored = demo || !current.result.outcome
        ? {}
        : toStoredScan(current.result, {
            captureSessionId: captureSessionRef.current,
            imageId: current.imageId || '',
          });
      const payload = {
        ...stored,
        imageUri: current.uri,
        predictedDisease: current.result.label,
        diseaseTitle: isInconclusive ? 'Inconclusive' : info.title,
        confidence: current.result.confidence,
        alternatives: current.result.alternatives || [],
        recommendation: isInconclusive ? null : getRecommendationSnapshot(current.result.label),
        screeningStatus: demo ? 'Demo' : 'Completed',
        imageSource: demo ? 'demo' : 'captured',
        farmId: linkedFarmId,
        farmName: linkedFarmName,
        farmIdentification: linkedFarmIdentification,
        pigDocId: linkedPigDocId,
        pigId: linkedPigId,
        userDisplayName: getCurrentUser()?.displayName || '',
        userEmail: getCurrentUser()?.email || '',
      };
      const response = demo
        ? await saveDemoScreening(payload)
        : await saveScreeningRecord(payload);

      if (!response?.success) {
        throw new Error(response?.error || 'Could not save the screening.');
      }

      const saved = {
        previewId: current.id,
        screeningId: response.screening?.screeningId || '',
        imageUri: response.screening?.imageUri || current.uri,
      };
      if (mountedRef.current) {
        setSavedCapture(saved);
        if (!silent) setScanNote('Screening saved to Screening History.');
      }
      return saved;
    } catch (error) {
      if (mountedRef.current && !silent) {
        showNotice('Could not save', error.message);
      }
      return false;
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  const openResults = async () => {
    if (!preview) return;
    const current = preview;
    const saved = await saveCurrentResult({ silent: true });
    router.push({
      pathname: '/Results',
      params: {
        imageUri: saved?.imageUri || current.uri,
        disease: current.result.label,
        outcome: current.result.outcome || '',
        confidence: String(current.result.confidence),
        alternatives: JSON.stringify(current.result.alternatives || []),
        retake: JSON.stringify(current.result.retakeInstructions || []),
        reasons: JSON.stringify(current.result.uncertaintyReasons || []),
        modelVersion: current.result.modelVersion || '',
        policyVersion: current.result.policyVersion || '',
        box: current.result.bbox ? JSON.stringify(current.result.bbox) : '',
        farmName: linkedFarmName,
        pigId: linkedPigId,
        screeningId: saved?.screeningId || '',
        savePending: saved ? '0' : '1',
      },
    });
  };

  const scanAgain = () => {
    previewRef.current = null;
    failuresRef.current = 0;
    setPreview(null);
    setScanNote(autoScanRef.current ? null : 'Auto-scan paused.');
  };

  const resultInfo = preview ? getRecommendations(preview.result.label) : null;
  const previewOutcome = preview?.result?.outcome;
  const previewTitle = !preview
    ? ''
    : previewOutcome === OUTCOME.INCONCLUSIVE
      ? 'Inconclusive'
      : previewOutcome === OUTCOME.NO_SIGNS
        ? 'No visible signs detected'
        : previewOutcome === OUTCOME.DISEASE
          ? `Possible: ${resultInfo.title}`
          : resultInfo.title;
  const currentSaved = Boolean(preview && savedCapture?.previewId === preview.id);
  const scanNoteIsWarning = Boolean(
    scanNote && /no confident|slow|offline|failed|could not|error|timed out/i.test(scanNote)
  );
  const liveStatus = !autoScan
    ? 'Paused'
    : analyzing
      ? 'Analyzing…'
      : cameraReady
        ? 'Auto-scanning'
        : 'Starting…';
  const liveDotColor = !autoScan
    ? colors.textSoft
    : analyzing
      ? colors.warning
      : cameraReady
        ? colors.healthy
        : colors.warning;

  if (!consented) {
    return (
      <SafeAreaView style={styles.consentSafe} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.consentScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.consentIcon}>
            <Ionicons name="shield-checkmark-outline" size={26} color={colors.primary} />
          </View>
          <AppText variant="pageTitle" align="center" style={styles.centerTitle}>
            Camera Consent
          </AppText>
          <AppText
            variant="supporting"
            color={colors.textMuted}
            align="center"
            style={styles.centerText}
          >
            Consent is required before opening the live auto-scan camera.
          </AppText>

          <Card style={styles.consentCard} padding={16}>
            {CONSENT_POINTS.map((point) => (
              <View key={point} style={styles.consentPoint}>
                <Ionicons name="checkmark-circle" size={17} color={colors.accent} style={styles.pointIcon} />
                <AppText variant="supporting" color={colors.textSecondary} style={styles.flex1}>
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
              {checked ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
            </View>
            <AppText variant="supporting" color={colors.text} style={styles.flex1}>
              I understand and consent to image capture, analysis, and storage for
              swine skin disease screening.
            </AppText>
          </Pressable>

          <Button
            label="I Agree & Open Camera"
            onPress={() => {
              if (!checked) {
                showNotice(
                  'Consent required',
                  'Please check the box to confirm your consent before opening the camera.'
                );
                return;
              }
              giveConsent();
              setConsented(true);
            }}
            disabled={!checked}
            style={styles.fullBtn}
          />
          <Button label="Cancel" variant="ghost" size="md" onPress={goBack} style={styles.cancelBtn} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!demo && !permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
        <AppText variant="supporting" color={colors.textMuted} style={styles.centerText}>
          Checking camera permission…
        </AppText>
      </View>
    );
  }

  if (!demo && !permission.granted) {
    return (
      <SafeAreaView style={styles.center} edges={['top', 'bottom']}>
        <View style={styles.consentIcon}>
          <Ionicons name="camera-outline" size={28} color={colors.primary} />
        </View>
        <AppText variant="pageTitle" align="center" style={styles.centerTitle}>
          Camera access needed
        </AppText>
        <AppText variant="supporting" color={colors.textMuted} align="center" style={styles.centerText}>
          DermaSwine AI uses the camera to automatically scan swine skin with YOLOv8. No shutter press is required.
        </AppText>
        <Button
          label="Grant Camera Permission"
          onPress={requestPermission}
          style={styles.permBtn}
        />
        <Button label="Go back" variant="ghost" size="md" onPress={goBack} style={styles.cancelBtn} />
      </SafeAreaView>
    );
  }

  const sheetBottom = Math.max(114, insets.bottom + 102);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {demo ? (
        <View style={styles.demoStage}>
          <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
            <View style={styles.topBar}>
              <IconButton
                icon="close"
                variant="dark"
                onPress={goBack}
                accessibilityLabel="Close camera"
              />
              <View style={styles.statusPill}>
                <View style={[styles.liveDot, { backgroundColor: colors.warning }]} />
                <AppText variant="label" color={colors.white}>
                  Demo Camera
                </AppText>
              </View>
              <View style={{ width: 42 }} />
            </View>

            <View style={styles.guideWrap} pointerEvents="none">
              <View style={styles.guide}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </View>
              <View style={styles.guideChip}>
                <AppText variant="caption" color={colors.white} align="center">
                  Simulated live auto-scan active
                </AppText>
              </View>
            </View>

            <View style={styles.bottomBar}>
              <Pressable
                style={({ pressed }) => [styles.deckBtn, pressed && styles.pressed]}
                onPress={toggleAutoScan}
              >
                <View style={styles.deckIcon}>
                  <Ionicons name={autoScan ? 'pause' : 'play'} size={20} color={colors.white} />
                </View>
                <AppText variant="caption" color={colors.white}>
                  {autoScan ? 'Pause' : 'Resume'}
                </AppText>
              </Pressable>

              <View style={styles.scanIndicator}>
                <View style={[styles.scanOrb, analyzing && styles.scanOrbActive]}>
                  {analyzing ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : (
                    <Ionicons name="flask-outline" size={24} color={colors.primary} />
                  )}
                </View>
              </View>

              <Pressable
                style={({ pressed }) => [styles.deckBtn, pressed && styles.pressed]}
                onPress={() => router.push('/History')}
              >
                <View style={styles.deckIcon}>
                  <Ionicons name="time-outline" size={20} color={colors.white} />
                </View>
                <AppText variant="caption" color={colors.white}>
                  History
                </AppText>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>
      ) : isFocused ? (
        <CameraView
          key={facing}
          ref={cameraRef}
          style={styles.camera}
          facing={facing}
          animateShutter={false}
          onCameraReady={handleCameraReady}
          onMountError={handleCameraError}
        >
          <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
            <View style={styles.topBar}>
              <IconButton
                icon="close"
                variant="dark"
                onPress={goBack}
                accessibilityLabel="Close camera"
              />

              <View style={styles.statusPill}>
                <View style={[styles.liveDot, { backgroundColor: liveDotColor }]} />
                <AppText variant="label" color={colors.white}>
                  {liveStatus}
                </AppText>
              </View>

              <IconButton
                icon="camera-reverse-outline"
                variant="dark"
                onPress={toggleFacing}
                accessibilityLabel="Switch camera"
              />
            </View>

            <View style={styles.guideWrap} pointerEvents="none">
              {(linkedFarmName || linkedPigId) ? (
                <View style={styles.contextBadge}>
                  <Ionicons name="leaf-outline" size={13} color={colors.light} />
                  <AppText variant="caption" color={colors.white} numberOfLines={1}>
                    {[linkedFarmName, linkedPigId ? `Pig ${linkedPigId}` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.guide}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </View>

              <View style={styles.guideChip}>
                <AppText variant="caption" color={colors.white} align="center">
                  Center the affected skin inside the frame
                </AppText>
              </View>
            </View>

            <View style={styles.bottomBar}>
              <Pressable
                style={({ pressed }) => [styles.deckBtn, pressed && styles.pressed]}
                onPress={toggleAutoScan}
                accessibilityRole="button"
                accessibilityLabel={autoScan ? 'Pause auto-scan' : 'Resume auto-scan'}
              >
                <View style={styles.deckIcon}>
                  <Ionicons
                    name={autoScan ? 'pause' : 'play'}
                    size={20}
                    color={colors.white}
                  />
                </View>
                <AppText variant="caption" color={colors.white}>
                  {autoScan ? 'Pause' : 'Resume'}
                </AppText>
              </Pressable>

              <View style={styles.scanIndicator}>
                <View style={[styles.scanOrb, analyzing && styles.scanOrbActive]}>
                  {analyzing ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : (
                    <Ionicons name="scan-outline" size={24} color={colors.primary} />
                  )}
                </View>
              </View>

              <Pressable
                style={({ pressed }) => [styles.deckBtn, pressed && styles.pressed]}
                onPress={() => router.push('/History')}
                accessibilityRole="button"
                accessibilityLabel="Open screening history"
              >
                <View style={styles.deckIcon}>
                  <Ionicons name="time-outline" size={20} color={colors.white} />
                </View>
                <AppText variant="caption" color={colors.white}>
                  History
                </AppText>
              </Pressable>
            </View>
          </SafeAreaView>
        </CameraView>
      ) : (
        <View style={styles.camera} />
      )}

      {preview && resultInfo && (
        <View style={[styles.resultSheet, { bottom: sheetBottom }]}>
          <Image
            source={{ uri: preview.uri }}
            style={styles.resultThumb}
          />
          <View style={styles.resultBody}>
            <View style={styles.resultHeader}>
              <AppText variant="cardTitle" style={styles.flex1} numberOfLines={1}>
                {previewTitle}
              </AppText>
              {previewOutcome === OUTCOME.INCONCLUSIVE ? (
                <StatusChip label="Retake" tone="warning" solid />
              ) : (
                <StatusChip
                  label={`${Math.round(preview.result.confidence * 100)}%`}
                  severity={resultInfo.severity}
                  solid
                />
              )}
            </View>

            <AppText variant="caption" color={colors.textMuted} style={styles.resultMeta}>
              {previewOutcome === OUTCOME.INCONCLUSIVE
                ? 'The model could not reach a reliable result. Retake in bright, even light, closer to the skin.'
                : `Raw model score at ${formatTime(preview.capturedAt)} (not a diagnosis)`}
            </AppText>

            {scanNote ? (
              <AppText
                variant="caption"
                color={scanNoteIsWarning ? colors.warning : colors.primary}
                numberOfLines={2}
                style={styles.resultNote}
              >
                {scanNote}
              </AppText>
            ) : null}

            <View style={styles.resultActions}>
              <Button
                label="Full Result"
                size="md"
                onPress={openResults}
                style={styles.flex1}
              />
              <Button
                label="Scan Again"
                variant="secondary"
                size="md"
                onPress={scanAgain}
                disabled={saving}
              />
              <Button
                label={currentSaved ? 'Saved' : saving ? 'Saving…' : 'Save'}
                variant="secondary"
                size="md"
                onPress={() => saveCurrentResult()}
                disabled={saving || currentSaved}
              />
            </View>
          </View>
        </View>
      )}

      {!preview && (
        <View style={[styles.scanNoteCard, { bottom: sheetBottom }]}>
          <Ionicons
            name={analyzing ? 'hourglass-outline' : 'scan-circle-outline'}
            size={18}
            color={colors.primary}
          />
          <AppText variant="caption" color={colors.textSecondary} style={styles.flex1}>
            {scanNote || 'Hold steady over the affected skin area.'}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1E110A' },
  demoStage: { flex: 1, backgroundColor: '#3A2316' },
  camera: { flex: 1 },
  flex1: { flex: 1 },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(9, 39, 24, 0.65)',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  guideWrap: { alignItems: 'center', width: '100%', paddingHorizontal: 24 },
  contextBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(18, 71, 44, 0.85)',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 12,
    maxWidth: '88%',
  },
  guide: {
    width: '76%',
    maxWidth: 290,
    aspectRatio: 1,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.03)',
    position: 'relative',
  },
  corner: { position: 'absolute', width: 28, height: 28, borderColor: colors.white },
  cornerTL: { top: -1, left: -1, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 18 },
  cornerTR: { top: -1, right: -1, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 18 },
  cornerBL: { bottom: -1, left: -1, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 18 },
  cornerBR: { bottom: -1, right: -1, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 18 },
  guideChip: {
    marginTop: 12,
    backgroundColor: 'rgba(0,0,0,0.52)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingBottom: 18,
  },
  deckBtn: { width: 76, alignItems: 'center', gap: 5 },
  deckIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(9, 39, 24, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanIndicator: { alignItems: 'center', justifyContent: 'center' },
  scanOrb: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  scanOrbActive: { borderColor: colors.healthy },
  pressed: { opacity: 0.78, transform: [{ scale: 0.96 }] },
  resultSheet: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    flexDirection: 'row',
    ...shadow.raised,
  },
  resultThumb: {
    width: 82,
    height: 82,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
  },
  resultBody: { flex: 1, marginLeft: 12 },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  resultMeta: { marginTop: 3 },
  resultNote: { marginTop: 4 },
  resultActions: { flexDirection: 'row', marginTop: 10, gap: 8 },
  scanNoteCard: {
    position: 'absolute',
    left: 20,
    right: 20,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    ...shadow.card,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: 28,
  },
  consentSafe: { flex: 1, backgroundColor: colors.background },
  consentScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  consentIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerTitle: { marginTop: 14 },
  centerText: { marginTop: 8, maxWidth: 310 },
  consentCard: { marginTop: 18, width: '100%', gap: 12 },
  consentPoint: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  pointIcon: { marginTop: 1 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 16,
    gap: 10,
    width: '100%',
    minHeight: 48,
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
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  fullBtn: { marginTop: 16, width: '100%' },
  permBtn: { marginTop: 20, minWidth: 220 },
  cancelBtn: { marginTop: 8 },
});
