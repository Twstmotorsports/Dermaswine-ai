import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { typography } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

/**
 * @param {object} props
 * @param {keyof typeof typography} [props.variant]
 * @param {string} [props.color]
 * @param {'auto' | 'left' | 'right' | 'center' | 'justify'} [props.align]
 * @param {any} [props.style]
 * @param {React.ReactNode} [props.children]
 */
export default function AppText({
  variant = 'body',
  color,
  align,
  style,
  children,
  maxFontSizeMultiplier = 1.35,
  ...rest
}) {
  const { colors } = useAppTheme();

  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        styles.base,
        typography[variant] || typography.body,
        { color: color || colors.text },
        align ? { textAlign: align } : null,
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    includeFontPadding: false,
  },
});
