import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { EmptyState, ScreenContainer } from '../components/ui';

export default function NotFound() {
  const router = useRouter();

  return (
    <ScreenContainer scroll={false} contentStyle={styles.center}>
      <EmptyState
        icon="compass-outline"
        title="Page not found"
        description="The link you followed does not exist in DermaSwine AI."
        actionLabel="Back to Home"
        onAction={() => router.replace('/')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
  },
});
