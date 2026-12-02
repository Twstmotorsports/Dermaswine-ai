import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme';

export default function Logo({ size = 96, showWordmark = true, light = false }) {
  const scale = size / 96;
  return (
    <View style={styles.wrap}>
      <LinearGradient
        colors={['#8F5A36', '#4A2C1A', '#2E1A0F']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.badge,
          { width: size, height: size, borderRadius: size * 0.29 },
        ]}
      >
        <View
          style={[
            styles.innerTile,
            {
              width: 56 * scale,
              height: 56 * scale,
              borderRadius: 15 * scale,
            },
          ]}
        >
          <View
            style={[
              styles.crossVertical,
              { width: 10 * scale, height: 32 * scale, borderRadius: 5 * scale },
            ]}
          />
          <View
            style={[
              styles.crossHorizontal,
              { width: 32 * scale, height: 10 * scale, borderRadius: 5 * scale },
            ]}
          />
        </View>
      </LinearGradient>

      {showWordmark && (
        <Text style={[styles.wordmark, light && styles.wordmarkLight]}>
          Derma<Text style={styles.wordmarkAccent}>Swine</Text> AI
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2A180C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  innerTile: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crossVertical: {
    position: 'absolute',
    backgroundColor: '#4A2C1A',
  },
  crossHorizontal: {
    position: 'absolute',
    backgroundColor: '#4A2C1A',
  },
  wordmark: {
    marginTop: 12,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: colors.text,
  },
  wordmarkLight: {
    color: colors.white,
  },
  wordmarkAccent: {
    color: '#8F5A36',
  },
});
