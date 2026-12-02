import React from 'react';
import { View, TextInput, StyleSheet } from 'react-native';
import AppText from './AppText';
import { fontFamily } from '../../theme';
import { useAppTheme } from '../../services/themeMode';

export default function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  left = null,
  right = null,
  style,
  inputStyle,
  ...rest
}) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.wrap, style]}>
      {label ? (
        <AppText variant="label" color={colors.textSecondary} style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.inputBox,
          { backgroundColor: colors.background, borderColor: colors.border },
          multiline && styles.inputBoxMultiline,
        ]}
      >
        {left ? <View style={styles.leftSlot}>{left}</View> : null}
        <TextInput
          style={[
            styles.input,
            left && styles.inputWithLeft,
            { color: colors.text },
            multiline && styles.inputMultiline,
            inputStyle,
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSoft}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          {...rest}
        />
        {right}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 12,
  },
  label: {
    marginBottom: 6,
    fontSize: 12.5,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
  },
  inputBoxMultiline: {
    alignItems: 'flex-start',
    minHeight: 108,
  },
  leftSlot: {
    paddingLeft: 14,
    paddingRight: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: 14.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputWithLeft: {
    paddingLeft: 10,
  },
  inputMultiline: {
    minHeight: 104,
  },
});
