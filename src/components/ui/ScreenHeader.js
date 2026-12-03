import React from 'react';
import { Platform, StatusBar, View, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from './AppText';
import { spacing } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function ScreenHeader({ title, onBack, right = null }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const androidBar = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 36;
  const topPad =
    insets.top > 0
      ? insets.top + 8
      : Platform.OS === 'ios'
        ? 44
        : androidBar + (Platform.OS === 'android' ? 8 : 0);

  const handleBack = () => {
    if (typeof onBack === 'function') {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: topPad,
          backgroundColor: colors.background,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={styles.sideSlot}>
        <Pressable
          onPress={handleBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
      </View>

      <AppText variant="cardTitle" style={styles.title} numberOfLines={1}>
        {title}
      </AppText>

      <View style={[styles.sideSlot, styles.rightSlot]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderBottomWidth: 1,
    minHeight: 56,
  },
  sideSlot: {
    minWidth: 78,
    justifyContent: 'center',
  },
  rightSlot: {
    alignItems: 'flex-end',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
  },
});
