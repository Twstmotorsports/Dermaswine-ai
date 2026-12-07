import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText, Button, Card, ListRow, SectionHeader } from '../../components/ui';
import { radius, spacing, shadow } from '../../theme';
import { useAppTheme } from '../../services/themeMode';
import {
  getCurrentUser,
  subscribeToAuth,
  logOut,
} from '../../services/FirebaseService';
import {
  isDemoMode,
  setDemoMode,
  subscribeToDemoMode,
  resetDemoData,
} from '../../services/demoMode';
import { confirmAction, showNotice, showToast } from '../../utils/dialog';
import { resetGate, startTour } from '../../services/tourService';
import { useDevMode } from '../../services/devMode';

const SECTIONS = [
  {
    title: 'Information & Support',
    items: [
      { title: 'How It Works', icon: 'git-branch-outline', route: '/HowItWorks' },
      { title: 'Contact', icon: 'mail-outline', route: '/Contact' },
    ],
  },
];

export default function More() {
  const router = useRouter();
  const { colors, isDark, setDark } = useAppTheme();
  const [user, setUser] = useState(getCurrentUser());
  const [demo, setDemo] = useState(isDemoMode());
  const [devMode, setDevMode] = useDevMode();

  useEffect(() => {
    const unsubAuth = subscribeToAuth(setUser);
    const unsubDemo = subscribeToDemoMode(setDemo);
    return () => {
      unsubAuth();
      unsubDemo();
    };
  }, []);

  const handleSignOut = () => {
    confirmAction({
      title: 'Sign out?',
      message: 'You can sign back in anytime to access your cloud-synced records.',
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

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <AppText variant="pageTitle">More</AppText>

      {/* Espresso Gradient Account Card */}
      <View style={styles.accountWrap}>
        <LinearGradient
          colors={['#8A5632', '#4A2C1A', '#2A180D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.accountCard}
        >
          <View style={styles.accountRow}>
            <Pressable
              onPress={() => router.push('/Auth')}
              style={({ pressed }) => [styles.accountMain, pressed && styles.pressed]}
            >
              <View style={styles.accountIcon}>
                <Ionicons
                  name={user ? 'person' : 'log-in-outline'}
                  size={22}
                  color="#FFFFFF"
                />
              </View>
              <View style={styles.accountBody}>
                <AppText variant="cardTitle" color="#FFFFFF" numberOfLines={1}>
                  {user ? user.displayName || user.email || 'Signed in' : 'Sign in or Register'}
                </AppText>
                <AppText variant="caption" color="rgba(255,255,255,0.8)" style={styles.accountSub}>
                  {user
                    ? 'Cloud sync active across devices'
                    : 'Sync farms, pigs, and screening history'}
                </AppText>
              </View>
              {!user && (
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.75)" />
              )}
            </Pressable>
            {user ? (
              <Pressable
                style={styles.signOutPill}
                onPress={handleSignOut}
                hitSlop={8}
              >
                <AppText variant="label" color="#FFFFFF">
                  Sign out
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </LinearGradient>
      </View>

      {/* Preferences: Dark Theme + Demo Mode */}
      <View style={styles.section}>
        <SectionHeader title="Preferences" />
        <Card padding={0} style={styles.groupCard}>
          <ListRow
            icon={isDark ? 'moon-outline' : 'sunny-outline'}
            title="Dark theme"
            subtitle={isDark ? 'Espresso dark mode' : 'Warm cream light mode'}
            showChevron={false}
            bordered
            right={
              <Switch
                value={isDark}
                onValueChange={(value) => setDark(value)}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            }
          />
          <ListRow
            icon="flask-outline"
            title="Demo Mode"
            subtitle={demo ? 'Using sample farms, pigs, and scans' : 'Try the app with sample data'}
            showChevron={false}
            bordered
            right={
              <Switch
                value={demo}
                onValueChange={(value) => setDemoMode(value)}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            }
          />
          {demo && (
            <ListRow
              icon="refresh-outline"
              title="Reset sample data"
              bordered
              onPress={() => {
                resetDemoData();
                showNotice('Sample data reset', 'Demo farms, pigs, and screenings have been restored.');
              }}
            />
          )}
          <ListRow
            icon="code-slash-outline"
            title="Developer Mode"
            subtitle={devMode ? 'Debug panel enabled on Screening Results' : 'Hidden during ordinary use'}
            showChevron={false}
            bordered
            right={
              <Switch
                value={devMode}
                onValueChange={(value) => setDevMode(value)}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            }
          />
          <ListRow
            icon="compass-outline"
            title="Take app tour"
            subtitle="Interactive 1-minute walkthrough"
            bordered
            onPress={() => startTour()}
          />
          <ListRow
            icon="sparkles-outline"
            title="Intro slides"
            subtitle="Replay the welcome overview"
            onPress={() => router.push('/Onboarding')}
          />
        </Card>
      </View>

      {SECTIONS.map((section) => (
        <View key={section.title} style={styles.section}>
          <SectionHeader title={section.title} />
          <Card padding={0} style={styles.groupCard}>
            {section.items.map((item, idx) => (
              <ListRow
                key={item.title}
                icon={item.icon}
                title={item.title}
                subtitle={item.subtitle}
                bordered={idx < section.items.length - 1}
                onPress={() => router.push(item.route)}
              />
            ))}
          </Card>
        </View>
      ))}

      {user ? (
        <Button
          label="Log out"
          icon="log-out-outline"
          variant="danger"
          onPress={handleSignOut}
          style={styles.logoutBtn}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    paddingBottom: 32,
  },
  pressed: { opacity: 0.92 },
  accountWrap: {
    marginTop: 16,
    borderRadius: radius.xl,
    overflow: 'hidden',
    ...shadow.elevated,
  },
  accountCard: {
    padding: 18,
    borderRadius: radius.xl,
  },
  accountRow: { flexDirection: 'row', alignItems: 'center' },
  accountMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  accountIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountBody: { flex: 1, marginLeft: 13, marginRight: 8 },
  accountSub: { marginTop: 2 },
  signOutPill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  section: { marginTop: 22 },
  groupCard: { overflow: 'hidden' },
  logoutBtn: { marginTop: 22 },
});
