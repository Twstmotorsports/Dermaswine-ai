import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from './AppText';
import Button from './Button';
import Card from './Card';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function EmptyState({
  icon = 'document-outline',
  title,
  description,
  actionLabel,
  onAction,
  style,
}) {
  const { colors } = useAppTheme();

  return (
    <Card style={[styles.card, style]} padding={24}>
      <View style={[styles.iconWrap, { backgroundColor: colors.light }]}>
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>
      <AppText variant="sectionTitle" align="center" style={styles.title}>
        {title}
      </AppText>
      {description ? (
        <AppText
          variant="supporting"
          color={colors.textMuted}
          align="center"
          style={styles.desc}
        >
          {description}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          size="md"
          style={styles.btn}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 14,
  },
  desc: {
    marginTop: 6,
    maxWidth: 280,
  },
  btn: {
    marginTop: 16,
    minWidth: 160,
  },
});
