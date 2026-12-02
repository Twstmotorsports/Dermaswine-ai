import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText } from '../../components/ui';
import History from '../../screens/HistoryView';
import Analytics from '../../screens/AnalyticsView';
import { useAppTheme } from '../../services/themeMode';
import { radius, spacing } from '../../theme';

export default function HistoryTab() {
  const { section } = useLocalSearchParams();
  const { colors } = useAppTheme();
  const [segment, setSegment] = useState(
    String(section || '') === 'analytics' ? 'analytics' : 'history'
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.tabWrap}>
        <AppText variant="pageTitle" style={styles.title}>
          History &amp; Analytics
        </AppText>
        <View style={[styles.tabs, { backgroundColor: colors.surfaceSubtle }]}>
          <Pressable
            style={[
              styles.tabBtn,
              segment === 'history' && { backgroundColor: colors.primary },
            ]}
            onPress={() => setSegment('history')}
            accessibilityRole="tab"
            accessibilityState={{ selected: segment === 'history' }}
          >
            <AppText
              variant="label"
              color={segment === 'history' ? '#FFFFFF' : colors.textMuted}
            >
              History
            </AppText>
          </Pressable>
          <Pressable
            style={[
              styles.tabBtn,
              segment === 'analytics' && { backgroundColor: colors.primary },
            ]}
            onPress={() => setSegment('analytics')}
            accessibilityRole="tab"
            accessibilityState={{ selected: segment === 'analytics' }}
          >
            <AppText
              variant="label"
              color={segment === 'analytics' ? '#FFFFFF' : colors.textMuted}
            >
              Analytics
            </AppText>
          </Pressable>
        </View>
      </View>

      <View style={styles.body}>
        {segment === 'analytics' ? (
          <Analytics embedded />
        ) : (
          <History embedded />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  tabWrap: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: 4,
  },
  title: {
    marginBottom: 12,
  },
  tabs: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: radius.pill,
  },
  body: {
    flex: 1,
  },
});
