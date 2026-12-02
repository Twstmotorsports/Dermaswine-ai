import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText } from '../../components/ui';
import FarmManagement from '../../screens/FarmManagementView';
import Diseases from '../../screens/DiseasesView';
import { useAppTheme } from '../../services/themeMode';
import { radius, spacing } from '../../theme';

export default function FarmsTab() {
  const { section } = useLocalSearchParams();
  const { colors } = useAppTheme();
  const [segment, setSegment] = useState(
    String(section || '') === 'diseases' ? 'diseases' : 'farm'
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.tabWrap}>
        <View style={[styles.tabs, { backgroundColor: colors.surfaceSubtle }]}>
          <Pressable
            style={[
              styles.tabBtn,
              segment === 'farm' && { backgroundColor: colors.primary },
            ]}
            onPress={() => setSegment('farm')}
            accessibilityRole="tab"
            accessibilityState={{ selected: segment === 'farm' }}
          >
            <AppText
              variant="label"
              color={segment === 'farm' ? '#FFFFFF' : colors.textMuted}
            >
              My farm
            </AppText>
          </Pressable>
          <Pressable
            style={[
              styles.tabBtn,
              segment === 'diseases' && { backgroundColor: colors.primary },
            ]}
            onPress={() => setSegment('diseases')}
            accessibilityRole="tab"
            accessibilityState={{ selected: segment === 'diseases' }}
          >
            <AppText
              variant="label"
              color={segment === 'diseases' ? '#FFFFFF' : colors.textMuted}
            >
              Diseases
            </AppText>
          </Pressable>
        </View>
      </View>

      <View style={styles.body}>
        {segment === 'diseases' ? (
          <Diseases embedded />
        ) : (
          <FarmManagement embedded />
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
