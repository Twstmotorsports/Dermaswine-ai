import React, { useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AppText,
  Button,
  Card,
  FormField,
  ScreenContainer,
  ScreenHeader,
} from '../../components/ui';
import { radius } from '../../theme';
import { useAppTheme } from '../../services/themeMode';
import { sendMessage } from '../../services/FirebaseService';
import { showNotice } from '../../utils/dialog';

const CONTACT_EMAIL = 'dermaswine.ai@gmail.com';

export default function Contact() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (!name.trim() || !email.trim() || !message.trim()) {
      showNotice('Missing details', 'Please complete all fields before sending.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      showNotice('Invalid email', 'Please enter a valid email address.');
      return;
    }

    setSending(true);
    const result = await sendMessage({
      name: name.trim(),
      email: email.trim(),
      message: message.trim(),
    });
    setSending(false);

    if (!result.success) {
      showNotice('Could not send', result.error);
      return;
    }

    setName('');
    setEmail('');
    setMessage('');
    showNotice(
      'Message sent',
      'Thank you. The DermaSwine AI team will get back to you shortly.'
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex1}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenContainer header={<ScreenHeader title="Contact" />}>
        <View style={styles.infoRow}>
          <Card style={styles.infoCard} padding={14}>
            <Ionicons name="location-outline" size={18} color={colors.primary} />
            <AppText variant="caption" color={colors.textMuted} style={styles.infoLabel}>
              Coverage
            </AppText>
            <AppText variant="bodyStrong" style={styles.infoValue}>
              Davao Region, PH
            </AppText>
          </Card>

          <Card
            style={styles.infoCard}
            padding={14}
            onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}
          >
            <Ionicons name="mail-outline" size={18} color={colors.primary} />
            <AppText variant="caption" color={colors.textMuted} style={styles.infoLabel}>
              Email
            </AppText>
            <AppText variant="bodyStrong" style={styles.infoValue} numberOfLines={1}>
              {CONTACT_EMAIL}
            </AppText>
          </Card>
        </View>

        <Card style={styles.formCard} padding={16}>
          <AppText variant="sectionTitle">Send a message</AppText>

          <FormField
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder="Your name"
          />

          <FormField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <FormField
            label="Message"
            value={message}
            onChangeText={setMessage}
            placeholder="How can we help?"
            multiline
          />

          <Button
            label="Send Message"
            icon="send-outline"
            onPress={submit}
            loading={sending}
            style={styles.submitBtn}
          />
        </Card>

        <Card variant="tinted" padding={13} style={styles.note}>
          <View style={styles.noteRow}>
            <Ionicons name="time-outline" size={17} color={colors.primary} />
            <AppText variant="caption" color={colors.textSecondary} style={styles.flex1}>
              Typical response time is 1–2 business days. For urgent animal
              health concerns, contact your local veterinarian immediately.
            </AppText>
          </View>
        </Card>
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  flex1: { flex: 1 },
  infoRow: { flexDirection: 'row', gap: 10 },
  infoCard: { flex: 1 },
  infoLabel: { marginTop: 8 },
  infoValue: { marginTop: 2, fontSize: 13.5 },
  formCard: { marginTop: 14 },
  submitBtn: { marginTop: 18 },
  note: { marginTop: 16, borderRadius: radius.md },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
});
