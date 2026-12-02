import React from 'react';
import { View, Pressable, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from './AppText';
import { useAppTheme } from '../../services/themeMode';

const SLOTS = [
  { key: 'index', label: 'Home', icon: 'home-outline', activeIcon: 'home', kind: 'tab', href: '/' },
  { key: 'farms', label: 'Farm', icon: 'paw-outline', activeIcon: 'paw', kind: 'tab', href: '/farms' },
  { key: 'detect', label: 'Scan', icon: 'scan-outline', activeIcon: 'scan', kind: 'center', href: '/detect' },
  { key: 'history', label: 'History', icon: 'bar-chart-outline', activeIcon: 'bar-chart', kind: 'tab', href: '/history' },
  { key: 'more', label: 'More', icon: 'ellipsis-horizontal', activeIcon: 'ellipsis-horizontal', kind: 'tab', href: '/more' },
];

export default function BottomTabBar({
  state,
  navigation,
  emitter,
  navigateToTab,
  insets: tabBarInsets,
}) {
  const router = useRouter();
  const hookInsets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isNarrow = width < 360;
  const { colors, dark } = useAppTheme();
  const bottomInset = tabBarInsets?.bottom ?? hookInsets.bottom ?? 0;
  const bottomPad =
    bottomInset > 0 ? bottomInset + 6 : Platform.OS === 'ios' ? 24 : 12;

  const activeRouteName = state.routes[state.index]?.name;

  const goTab = (routeName, href) => {
    const targetRoute = state.routes.find((r) => r.name === routeName);
    const isFocused = activeRouteName === routeName;

    if (targetRoute) {
      const payload = {
        type: 'tabPress',
        target: targetRoute.key,
        canPreventDefault: true,
      };
      const event =
        typeof emitter?.emit === 'function'
          ? emitter.emit(payload)
          : typeof navigation?.emit === 'function'
            ? navigation.emit(payload)
            : { defaultPrevented: false };

      if (!isFocused && !event?.defaultPrevented) {
        if (typeof navigateToTab === 'function') {
          navigateToTab(targetRoute.key);
        } else if (typeof navigation?.navigate === 'function') {
          navigation.navigate(targetRoute.name, targetRoute.params);
        } else {
          router.navigate(href);
        }
      }
      return;
    }

    router.push(href);
  };

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: bottomPad,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
      ]}
    >
      {SLOTS.map((slot) => {
        const isFocused = activeRouteName === slot.key;

        if (slot.kind === 'center') {
          return (
            <View
              key={slot.key}
              style={[styles.midWrap, isNarrow && styles.midWrapNarrow]}
            >
              <Pressable
                onPress={() => goTab('detect', '/detect')}
                accessibilityRole="tab"
                accessibilityState={{ selected: isFocused }}
                accessibilityLabel="Scan"
                style={({ pressed }) => [
                  styles.midOuter,
                  isNarrow && styles.midOuterNarrow,
                  { borderColor: colors.background },
                  pressed && styles.pressed,
                ]}
              >
                <LinearGradient
                  colors={['#8F5A36', '#4A2C1A', '#2E1A0F']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.midGrad}
                >
                  <Ionicons name="scan-outline" size={isNarrow ? 19 : 22} color="#FFFFFF" />
                  <AppText variant="caption" color="#FFFFFF" style={styles.midLabel}>
                    {slot.label}
                  </AppText>
                </LinearGradient>
              </Pressable>
            </View>
          );
        }

        const activeColor = dark ? colors.text : colors.primary;

        return (
          <Pressable
            key={slot.key}
            onPress={() =>
              slot.kind === 'tab' ? goTab(slot.key, slot.href) : router.push(slot.href)
            }
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={slot.label}
            style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
          >
            <View
              style={[
                styles.indicator,
                isFocused && { backgroundColor: colors.primary },
              ]}
            />
            <Ionicons
              name={isFocused ? slot.activeIcon : slot.icon}
              size={21}
              color={isFocused ? activeColor : colors.textMuted}
            />
            <AppText
              variant="caption"
              color={isFocused ? activeColor : colors.textMuted}
              style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
              numberOfLines={1}
            >
              {slot.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    gap: 2,
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    top: -7,
    width: 28,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: 'transparent',
  },
  tabLabel: {
    fontSize: 11,
  },
  tabLabelActive: {
    fontFamily: 'Satoshi-Bold',
  },
  midWrap: {
    width: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  midWrapNarrow: {
    width: 62,
  },
  midOuter: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginTop: -26,
    borderWidth: 4,
    overflow: 'hidden',
    shadowColor: '#2A180C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 8,
  },
  midOuterNarrow: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginTop: -20,
    borderWidth: 3,
  },
  midGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  midLabel: {
    fontSize: 10.5,
    fontFamily: 'Satoshi-Bold',
    lineHeight: 13,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.95 }],
  },
});
