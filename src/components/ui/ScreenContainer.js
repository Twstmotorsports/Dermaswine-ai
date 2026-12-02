import React from 'react';
import { ScrollView, View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function ScreenContainer({
  children,
  scroll = true,
  edges = ['top', 'bottom'],
  header = null,
  padded = true,
  contentStyle,
  style,
  keyboardShouldPersistTaps = 'handled',
}) {
  const { colors } = useAppTheme();

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        padded && styles.padded,
        styles.scrollBottom,
        contentStyle,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.padded, contentStyle]}>
      {children}
    </View>
  );

  if (!edges || edges.length === 0) {
    return (
      <View style={[styles.safe, { backgroundColor: colors.background }, style]}>
        {header}
        {body}
      </View>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }, style]}
      edges={edges}
    >
      {header}
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
  },
  scrollBottom: {
    paddingBottom: 36,
  },
});
