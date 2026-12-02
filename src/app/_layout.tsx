import React, { useCallback, useEffect, useState } from 'react';
import { LogBox, StyleSheet, View } from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { getCurrentUser, isFirebaseConfigured } from '../services/FirebaseService';
import { ThemeProvider, useAppTheme } from '../services/themeMode';
import { hasPassedGate } from '../services/tourService';
import AnimatedLaunchScreen from '../components/AnimatedLaunchScreen';
import AppDialogHost from '../components/AppDialogHost';
import TourOverlay from '../components/TourOverlay';
import { AppText } from '../components/ui';

LogBox?.ignoreLogs?.(['Sign-in failed:', 'Sign-up failed:']);
void SplashScreen.preventAutoHideAsync().catch(() => {});

function AppShell() {
  const router = useRouter();
  const pathname = usePathname();
  const { dark, colors } = useAppTheme();
  const [launchDone, setLaunchDone] = useState(false);

  const handleLaunchFinish = useCallback(() => {
    setLaunchDone(true);
    if (isFirebaseConfigured && pathname === '/' && !hasPassedGate() && !getCurrentUser()) {
      router.replace('/Onboarding');
    }
  }, [pathname, router]);

  const content = !isFirebaseConfigured ? (
    <View style={[styles.configScreen, { backgroundColor: colors.background }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <AppText variant="pageTitle" color={colors.primary} align="center">
        Firebase is not configured
      </AppText>
      <AppText
        variant="supporting"
        color={colors.textMuted}
        align="center"
        style={styles.configBody}
      >
        Add the EXPO_PUBLIC_FIREBASE_* values to your .env file, then restart
        Expo with `npx expo start -c`.
      </AppText>
    </View>
  ) : (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="Onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen
          name="Auth"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen name="Camera" options={{ animation: 'fade' }} />
        <Stack.Screen name="History" />
        <Stack.Screen name="Results" />
        <Stack.Screen name="disease/[id]" />
        <Stack.Screen name="Diseases" />
        <Stack.Screen name="HowItWorks" />
        <Stack.Screen name="Contact" />
        <Stack.Screen name="FarmManagement" />
        <Stack.Screen name="Analytics" />
      </Stack>
    </>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {content}
      </View>
      <TourOverlay />
      <AppDialogHost />
      {!launchDone && <AnimatedLaunchScreen onFinish={handleLaunchFinish} />}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    'Satoshi-Regular': require('../../assets/fonts/Satoshi-Regular.ttf'),
    'Satoshi-Medium': require('../../assets/fonts/Satoshi-Medium.ttf'),
    'Satoshi-Bold': require('../../assets/fonts/Satoshi-Bold.ttf'),
    'Satoshi-Black': require('../../assets/fonts/Satoshi-Black.ttf'),
  });

  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    if (!fontsLoaded && !fontError) return;
    let mounted = true;

    const prepare = async () => {
      try {
        await SplashScreen.hideAsync();
      } catch {
        // Ignore if splash is already hidden.
      } finally {
        if (mounted) setAppReady(true);
      }
    };

    prepare();
    return () => {
      mounted = false;
    };
  }, [fontsLoaded, fontError]);

  if (!appReady) {
    return <View style={styles.loadingBase} />;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loadingBase: {
    flex: 1,
    backgroundColor: '#F8F4EE',
  },
  configScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  configBody: {
    marginTop: 12,
    maxWidth: 340,
  },
});
