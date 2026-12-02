import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Pressable, Image, Platform, StatusBar } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Logo from './Logo';
import { AppText } from './ui';
import { radius, spacing } from '../theme';
import { useAppTheme } from '../services/themeMode';
import {
  getCurrentUser,
  subscribeToAuth,
  logOut,
} from '../services/FirebaseService';
import {
  isDemoMode,
  setDemoMode,
  subscribeToDemoMode,
} from '../services/demoMode';
import { confirmAction, showToast } from '../utils/dialog';
import { resetGate } from '../services/tourService';

export default function AppHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors, dark } = useAppTheme();
  const [user, setUser] = useState(getCurrentUser());
  const [demo, setDemo] = useState(isDemoMode());

  const isHome = pathname === '/' || pathname === '/index' || pathname === '/(tabs)';

  useEffect(() => {
    const unsubAuth = subscribeToAuth((nextUser) => setUser(nextUser));
    const unsubDemo = subscribeToDemoMode(setDemo);
    return () => {
      unsubAuth();
      unsubDemo();
    };
  }, []);

  const handleAuthPress = () => {
    if (!user) {
      router.push('/Auth');
      return;
    }
    confirmAction({
      title: 'Account',
      message: `${user.email || 'Signed in'}\n\nSign out of this device?`,
      confirmText: 'Sign out',
      destructive: true,
      onConfirm: async () => {
        await logOut();
        setUser(null);
        resetGate();
        showToast('Signed out');
        router.replace('/Onboarding');
      },
    });
  };

  const initial = (user?.displayName || user?.email || 'G')
    .charAt(0)
    .toUpperCase();

  const androidBar = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 36;
  const topPad =
    insets.top > 0
      ? insets.top + 8
      : Platform.OS === 'ios'
        ? 44
        : androidBar + (Platform.OS === 'android' ? 8 : 0);

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: topPad,
          backgroundColor: isHome ? colors.hero : colors.background,
          borderBottomColor: isHome ? 'transparent' : colors.border,
        },
      ]}
    >
      <Pressable
        style={styles.brand}
        onPress={() => router.navigate('/')}
        accessibilityRole="button"
        accessibilityLabel="DermaSwine AI Home"
      >
        <Logo size={34} showWordmark={false} />
        <AppText
          variant="cardTitle"
          color={isHome ? colors.white : colors.text}
          style={styles.title}
          numberOfLines={1}
        >
          DermaSwine AI
        </AppText>
      </Pressable>

      <View style={styles.actions}>
        {demo && (
          <Pressable
            onPress={() =>
              confirmAction({
                title: 'Demo Mode active',
                message: 'Sample farms, pigs, and screenings are shown. Exit Demo Mode?',
                confirmText: 'Exit Demo',
                onConfirm: () => setDemoMode(false),
              })
            }
            style={({ pressed }) => [
              styles.demoPill,
              {
                backgroundColor: colors.warningBg,
                borderColor: colors.warning,
              },
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Demo mode active"
          >
            <AppText variant="label" color={colors.warningText} style={styles.demoText}>
              DEMO
            </AppText>
          </Pressable>
        )}

        <Pressable
          style={({ pressed }) => [
            user
              ? [styles.avatar, { backgroundColor: colors.light, borderColor: colors.accent }]
              : [
                  styles.signIn,
                  {
                    backgroundColor: isHome
                      ? dark
                        ? '#F6EEE5'
                        : '#F8F4EE'
                      : colors.primary,
                  },
                ],
            pressed && styles.pressed,
          ]}
          onPress={handleAuthPress}
          accessibilityRole="button"
          accessibilityLabel={user ? 'Account options' : 'Sign in'}
        >
          {user ? (
            user.photoURL ? (
              <Image source={{ uri: user.photoURL }} style={styles.avatarImage} />
            ) : (
              <AppText variant="label" color={colors.accent} style={styles.avatarText}>
                {initial}
              </AppText>
            )
          ) : (
            <AppText
              variant="label"
              color={isHome ? '#4A2C1A' : colors.white}
              style={styles.signInText}
            >
              Sign in
            </AppText>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
    gap: 9,
  },
  title: {
    fontSize: 16.5,
    fontFamily: 'Satoshi-Black',
    letterSpacing: -0.2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  demoPill: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  demoText: {
    fontSize: 10.5,
    letterSpacing: 0.5,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signIn: {
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInText: {
    fontSize: 13,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 15,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
});
