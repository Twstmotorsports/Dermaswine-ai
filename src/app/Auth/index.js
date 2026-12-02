import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import Logo from '../../components/Logo';
import {
  AppText,
  Button,
  Card,
  FormField,
  ScreenContainer,
  ScreenHeader,
} from '../../components/ui';
import { radius, shadow } from '../../theme';
import { useAppTheme } from '../../services/themeMode';
import {
  getCurrentUser,
  subscribeToAuth,
  signIn,
  signUp,
  logOut,
  isImageStorageEnabled,
} from '../../services/FirebaseService';
import { confirmAction, showNotice, showToast, showWelcomeModal } from '../../utils/dialog';
import { hasPassedGate, passGate, resetGate, startTour } from '../../services/tourService';

const formatAuthError = (rawError, isLogin) => {
  const msg = String(rawError || '').toLowerCase();
  if (msg.includes('user-not-found')) {
    return 'No registered account was found with this email. Please check the address or tap Sign up to register.';
  }
  if (msg.includes('wrong-password')) {
    return 'Wrong password. Please check your password and try again.';
  }
  if (msg.includes('invalid-credential') || msg.includes('invalid-login-credentials')) {
    return isLogin
      ? 'Wrong password or unregistered email. Check your password and try again, or tap Sign up to register.'
      : 'Invalid credentials provided. Please check your email and password.';
  }
  if (msg.includes('email-already-in-use')) {
    return 'This email is already registered. Switch to Sign in to access your account.';
  }
  if (msg.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (msg.includes('weak-password')) {
    return 'Password is too weak. Please use at least 6 characters.';
  }
  if (msg.includes('too-many-requests')) {
    return 'Too many failed sign-in attempts. Please wait a moment and try again.';
  }
  if (msg.includes('network-request-failed')) {
    return 'Network error. Check your internet connection and try again.';
  }
  return rawError || (isLogin ? 'Could not sign in. Please try again.' : 'Could not create account. Please try again.');
};

export default function Auth() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const [user, setUser] = useState(getCurrentUser());
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => subscribeToAuth(setUser), []);

  const isLogin = mode === 'login';
  const topPad = Math.max(insets.top, Platform.OS === 'ios' ? 48 : 16);

  const extractName = (rawEmail) => {
    const local = String(rawEmail || '').split('@')[0];
    const match = local.match(/[A-Za-z]+/);
    if (!match) return 'there';
    const word = match[0];
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  };

  const enterApp = (displayName, isGuest = false) => {
    passGate();
    if (router.canDismiss()) {
      router.dismissAll();
    } else {
      router.replace('/');
    }
    if (isGuest) {
      showToast('Guest mode · data stays on this device');
      return;
    }
    setTimeout(() => {
      showWelcomeModal({
        name: displayName || 'there',
        onTour: () => startTour(),
        onScreen: () => router.navigate('/detect'),
      });
    }, 240);
  };

  const goBack = () => {
    if (!hasPassedGate()) {
      enterApp('there', true);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleSignOut = () => {
    confirmAction({
      title: 'Sign out?',
      message: 'You will switch back to on-device guest mode until you sign in again.',
      confirmText: 'Sign out',
      cancelText: 'Stay',
      destructive: true,
      icon: 'log-out-outline',
      onConfirm: async () => {
        await logOut();
        setUser(null);
        resetGate();
        showToast('Signed out');
        router.replace('/Onboarding');
      },
    });
  };

  const pickPhoto = async (fromCamera) => {
    try {
      const options = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      };
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

      if (!result.canceled && result.assets?.length) {
        setPhoto(result.assets[0].uri);
      }
    } catch (error) {
      showNotice('Photo error', error?.message || 'Could not select photo.');
    }
  };

  const validate = () => {
    setErrorMsg('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return false;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return false;
    }
    if (!isLogin && password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter both fields.');
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setErrorMsg('');
    setLoading(true);

    const origConsoleError = console.error;
    console.error = (...args) => {
      const first = String(args[0] || '');
      if (first.startsWith('Sign-in failed:') || first.startsWith('Sign-up failed:')) {
        return;
      }
      origConsoleError(...args);
    };

    let result;
    try {
      result = isLogin
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password, { imageUri: photo });
    } finally {
      console.error = origConsoleError;
    }

    setLoading(false);

    if (!result.success) {
      const raw = String(result.error || '').toLowerCase();
      const friendly = formatAuthError(result.error, isLogin);
      setErrorMsg(friendly);

      if (isLogin && raw.includes('wrong-password')) {
        showNotice(
          'Wrong password',
          'The password you entered for this account is incorrect. Please try again.',
          {
            tone: 'bad',
            icon: 'lock-closed-outline',
          }
        );
        return;
      }

      if (isLogin && raw.includes('user-not-found')) {
        confirmAction({
          title: 'Account not registered?',
          message: `No registered account was found for ${email.trim()}. Would you like to sign up with this email?`,
          cancelText: 'Try again',
          confirmText: 'Sign up',
          destructive: false,
          icon: 'person-add-outline',
          onConfirm: () => {
            setMode('signup');
            setConfirmPassword('');
            setErrorMsg('');
          },
        });
        return;
      }

      if (
        isLogin &&
        (raw.includes('invalid-credential') ||
          raw.includes('invalid-login-credentials'))
      ) {
        confirmAction({
          title: 'Wrong password or not registered',
          message: `Either the password for ${email.trim()} is wrong, or this email isn't registered yet.`,
          cancelText: 'Try again',
          confirmText: 'Sign up',
          destructive: false,
          icon: 'lock-closed-outline',
          onConfirm: () => {
            setMode('signup');
            setConfirmPassword('');
            setErrorMsg('');
          },
        });
        return;
      }

      showNotice(isLogin ? 'Sign in failed' : 'Sign up failed', friendly, {
        tone: 'bad',
        icon: 'alert-circle-outline',
      });
      return;
    }

    enterApp(extractName(email.trim()), false);
  };

  if (user) {
    const initial = (user.displayName || user.email || 'U').charAt(0).toUpperCase();
    return (
      <ScreenContainer header={<ScreenHeader title="Account" />}>
        <View style={styles.signedInHeader}>
          <View
            style={[
              styles.signedInAvatar,
              { backgroundColor: colors.light, borderColor: colors.primary },
            ]}
          >
            {user.photoURL ? (
              <Image source={{ uri: user.photoURL }} style={styles.avatar} />
            ) : (
              <AppText variant="display" color={colors.primary}>
                {initial}
              </AppText>
            )}
          </View>
          <AppText variant="pageTitle" style={styles.signedInTitle}>
            {user.displayName || 'Signed in'}
          </AppText>
          <AppText variant="supporting" color={colors.textMuted} style={styles.signedInSub}>
            {user.email || 'Account active'}
          </AppText>
        </View>

        <Card style={styles.syncCard} padding={16}>
          <View style={styles.syncRow}>
            <Ionicons name="cloud-done-outline" size={20} color={colors.primary} />
            <AppText variant="supporting" color={colors.textSecondary} style={styles.flex1}>
              Cloud sync is enabled for farms, pigs, and screening history.
            </AppText>
          </View>
        </Card>

        <Button
          label="Sign Out"
          icon="log-out-outline"
          variant="danger"
          onPress={handleSignOut}
          style={styles.submitBtn}
        />
      </ScreenContainer>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex1, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.flex1, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Curved Espresso Header */}
        <LinearGradient
          colors={[colors.hero, '#331D11']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: topPad + 4 }]}
        >
          <View style={styles.heroGlow} pointerEvents="none" />
          {hasPassedGate() ? (
            <View style={styles.heroTopRow}>
              <Pressable
                onPress={goBack}
                style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.heroBrand}>
            <Logo size={70} showWordmark={false} />
            <AppText variant="display" color="#FFFFFF" style={styles.heroTitle}>
              {isLogin ? 'Welcome back' : 'Create account'}
            </AppText>
            <AppText variant="supporting" color="rgba(255,255,255,0.78)" align="center" style={styles.heroSub}>
              {isLogin
                ? 'Sign in to sync your farm records.'
                : 'Sync your farm records on every device.'}
            </AppText>
          </View>
        </LinearGradient>

        {/* Overlapping Floating Auth Card */}
        <View style={styles.cardWrap}>
          <View
            style={[
              styles.floatingCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Segmented Mode Tabs */}
            <View style={[styles.modeTabs, { backgroundColor: colors.surfaceSubtle }]}>
              <Pressable
                style={[
                  styles.modeTab,
                  isLogin && [styles.modeTabActive, { backgroundColor: colors.primary }],
                ]}
                onPress={() => {
                  setMode('login');
                  setPhoto(null);
                  setConfirmPassword('');
                  setErrorMsg('');
                }}
              >
                <AppText
                  variant="bodyStrong"
                  color={isLogin ? '#FFFFFF' : colors.textMuted}
                >
                  Sign in
                </AppText>
              </Pressable>
              <Pressable
                style={[
                  styles.modeTab,
                  !isLogin && [styles.modeTabActive, { backgroundColor: colors.primary }],
                ]}
                onPress={() => {
                  setMode('signup');
                  setPhoto(null);
                  setConfirmPassword('');
                  setErrorMsg('');
                }}
              >
                <AppText
                  variant="bodyStrong"
                  color={!isLogin ? '#FFFFFF' : colors.textMuted}
                >
                  Sign up
                </AppText>
              </Pressable>
            </View>

            {!isLogin && isImageStorageEnabled && (
              <View style={styles.photoSection}>
                <Pressable
                  style={[
                    styles.avatarDashed,
                    { borderColor: colors.textMuted, backgroundColor: colors.surfaceSubtle },
                  ]}
                  onPress={() => pickPhoto(false)}
                >
                  {photo ? (
                    <Image source={{ uri: photo }} style={styles.avatar} />
                  ) : (
                    <View style={styles.avatarPlaceholder}>
                      <Ionicons name="camera-outline" size={22} color={colors.textMuted} />
                      <AppText variant="caption" color={colors.textMuted} style={styles.addPhotoText}>
                        Add photo
                      </AppText>
                    </View>
                  )}
                </Pressable>
              </View>
            )}

            <FormField
              label="Email"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              left={<Ionicons name="mail-outline" size={18} color={colors.textMuted} />}
              style={styles.firstField}
            />

            <FormField
              label="Password"
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="At least 6 characters"
              secureTextEntry={!showPassword}
              textContentType={isLogin ? 'password' : 'newPassword'}
              left={<Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />}
              right={
                <Pressable
                  style={styles.eye}
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={8}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={19}
                    color={colors.textMuted}
                  />
                </Pressable>
              }
            />

            {!isLogin ? (
              <FormField
                label="Confirm password"
                value={confirmPassword}
                onChangeText={(v) => {
                  setConfirmPassword(v);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Repeat password"
                secureTextEntry={!showPassword}
                textContentType="newPassword"
                left={<Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />}
              />
            ) : (
              <Pressable
                style={styles.forgotWrap}
                onPress={() =>
                  showNotice(
                    'Password reset',
                    'Contact dermaswine.ai@gmail.com or use your Firebase account recovery email.'
                  )
                }
                hitSlop={6}
              >
                <AppText variant="label" color={colors.accent}>
                  Forgot password?
                </AppText>
              </Pressable>
            )}

            {errorMsg ? (
              <View
                style={[
                  styles.errorBanner,
                  { backgroundColor: colors.dangerBg, borderColor: colors.danger },
                ]}
                accessibilityRole="alert"
              >
                <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                <AppText variant="caption" color={colors.danger} style={styles.flex1}>
                  {errorMsg}
                </AppText>
              </View>
            ) : null}

            <Button
              label={isLogin ? 'Sign In' : 'Create Account'}
              icon={isLogin ? 'log-in-outline' : 'person-add-outline'}
              onPress={handleSubmit}
              loading={loading}
              style={styles.submitBtn}
            />

            {!hasPassedGate() ? (
              <>
                <View style={styles.orRow}>
                  <View style={[styles.orLine, { backgroundColor: colors.border }]} />
                  <AppText variant="caption" color={colors.textMuted}>
                    or
                  </AppText>
                  <View style={[styles.orLine, { backgroundColor: colors.border }]} />
                </View>

                <Button
                  label="Continue as guest"
                  variant="secondary"
                  onPress={() => enterApp('there', true)}
                />
              </>
            ) : null}
          </View>

          <AppText variant="caption" color={colors.textMuted} align="center" style={styles.terms}>
            By continuing you agree to use DermaSwine AI as a screening aid only.
            Results must be confirmed by a licensed veterinarian.
          </AppText>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  scrollContent: {
    paddingBottom: 36,
  },
  pressed: { opacity: 0.78 },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 74,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    right: -60,
    top: -40,
    backgroundColor: 'rgba(199, 134, 88, 0.24)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBrand: {
    alignItems: 'center',
    marginTop: 10,
  },
  heroTitle: {
    marginTop: 14,
  },
  heroSub: {
    marginTop: 6,
    maxWidth: 280,
  },
  cardWrap: {
    paddingHorizontal: 18,
    marginTop: -46,
  },
  floatingCard: {
    borderRadius: 28,
    padding: 20,
    borderWidth: 1,
    ...shadow.elevated,
  },
  modeTabs: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: 4,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: radius.pill,
  },
  modeTabActive: {
    ...shadow.card,
  },
  signedInHeader: { alignItems: 'center', marginTop: 10 },
  signedInTitle: { marginTop: 14 },
  signedInSub: { marginTop: 6, maxWidth: 300 },
  signedInAvatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  syncCard: { marginTop: 22 },
  syncRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  photoSection: { alignItems: 'center', marginBottom: 14 },
  avatarDashed: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  addPhotoText: {
    fontSize: 11.5,
    marginTop: 2,
  },
  avatarWrap: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2,
  },
  avatar: { width: '100%', height: '100%', borderRadius: 38 },
  avatarPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  photoButtons: { flexDirection: 'row', marginTop: 10, gap: 10 },
  firstField: { marginTop: 0 },
  eye: { paddingHorizontal: 14, paddingVertical: 12 },
  submitBtn: { marginTop: 18 },
  forgotWrap: { alignSelf: 'flex-end', marginTop: 8 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    padding: 11,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 14,
  },
  orLine: {
    flex: 1,
    height: 1,
  },
  guestBtn: { marginTop: 12 },
  terms: { marginTop: 12, paddingHorizontal: 14 },
});
