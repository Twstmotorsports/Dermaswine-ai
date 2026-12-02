import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from './AppText';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function ListRow({
  icon,
  iconColor,
  iconBg,
  title,
  subtitle,
  right,
  showChevron = true,
  bordered = false,
  onPress,
  onLongPress,
  style,
}) {
  const { colors } = useAppTheme();

  const inner = (
    <View
      style={[
        styles.row,
        bordered && { borderBottomWidth: 1, borderBottomColor: colors.border },
        style,
      ]}
    >
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: iconBg || colors.light }]}>
          <Ionicons name={icon} size={19} color={iconColor || colors.accent} />
        </View>
      ) : null}
      <View style={styles.body}>
        <AppText variant="cardTitle" style={styles.title} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText
            variant="supporting"
            color={colors.textMuted}
            style={styles.subtitle}
            numberOfLines={2}
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
      {showChevron && onPress ? (
        <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
      ) : null}
    </View>
  );

  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="button"
        style={({ pressed }) => [
          pressed && { backgroundColor: colors.surfaceSubtle },
        ]}
      >
        {inner}
      </Pressable>
    );
  }

  return inner;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    minHeight: 56,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  body: {
    flex: 1,
    marginRight: 8,
  },
  title: {
    fontSize: 14.5,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 17,
  },
  right: {
    marginRight: 6,
  },
});
