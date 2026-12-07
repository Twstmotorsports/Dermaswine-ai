import React, { useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useScreeningImageUri } from '../../services/screeningImages';

const normalizeKind = (diseaseKey) => {
  const s = String(diseaseKey || '').toLowerCase();
  if (s.includes('healthy')) return 'healthy';
  if (s.includes('pox')) return 'pox';
  if (s.includes('exudative') || s.includes('epidermitis') || s.includes('greasy')) {
    return 'epi';
  }
  return 'mange';
};

const PALETTES = {
  healthy: ['#F0CDBD', '#E6B8A4'],
  mange: ['#E8BFAB', '#D9A58F'],
  pox: ['#EFC7B6', '#E2AB96'],
  epi: ['#E5C3A3', '#CFA07E'],
};

export default function ConditionThumb({
  uri,
  diseaseKey,
  size = 44,
  radius,
  style,
}) {
  const borderRadius = radius ?? size / 2;
  const boxStyle = { width: size, height: size, borderRadius, overflow: 'hidden' };
  // `uri` may be a single source or an ordered fallback list (best first).
  const [failed, setFailed] = useState([]);
  const candidates = (Array.isArray(uri) ? uri : [uri]).filter(Boolean);
  const currentSource = candidates.find((candidate) => !failed.includes(candidate)) || '';
  const photoUri = useScreeningImageUri(currentSource);

  if (photoUri) {
    return (
      <Image
        source={{ uri: photoUri }}
        style={[boxStyle, style]}
        resizeMode="cover"
        onError={() => setFailed((prev) => [...prev, currentSource])}
      />
    );
  }

  const kind = normalizeKind(diseaseKey);
  const gradColors = PALETTES[kind] || PALETTES.mange;
  const gradId = `ct_${kind}_${size}`;

  if (Platform.OS === 'web') {
    return (
      <View style={[boxStyle, style]}>
        <svg viewBox="0 0 44 44" width={size} height={size}>
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradColors[0]} />
              <stop offset="100%" stopColor={gradColors[1]} />
            </linearGradient>
          </defs>
          <rect width="44" height="44" fill={`url(#${gradId})`} />
          {kind === 'mange' && (
            <>
              <circle cx="13.5" cy="15.5" r="5" fill="#A8705A" />
              <circle cx="28.5" cy="26.5" r="4.2" fill="#9A6350" />
            </>
          )}
          {kind === 'pox' && (
            <>
              <circle cx="22" cy="22" r="7.2" fill="#E9A99A" />
              <circle cx="22" cy="22" r="4.2" fill="#C9605A" />
            </>
          )}
          {kind === 'epi' && (
            <circle cx="18" cy="22" r="7.8" fill="#B08A3C" />
          )}
        </svg>
      </View>
    );
  }

  return (
    <LinearGradient
      colors={gradColors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[boxStyle, styles.nativeWrap, style]}
    >
      {kind === 'mange' && (
        <>
          <View
            style={[
              styles.spot,
              {
                width: size * 0.23,
                height: size * 0.23,
                borderRadius: size * 0.12,
                left: size * 0.2,
                top: size * 0.24,
                backgroundColor: '#A8705A',
              },
            ]}
          />
          <View
            style={[
              styles.spot,
              {
                width: size * 0.19,
                height: size * 0.19,
                borderRadius: size * 0.1,
                right: size * 0.22,
                bottom: size * 0.26,
                backgroundColor: '#9A6350',
              },
            ]}
          />
        </>
      )}
      {kind === 'pox' && (
        <View
          style={[
            styles.spot,
            {
              width: size * 0.34,
              height: size * 0.34,
              borderRadius: size * 0.17,
              backgroundColor: '#E9A99A',
              alignItems: 'center',
              justifyContent: 'center',
            },
          ]}
        >
          <View
            style={{
              width: size * 0.19,
              height: size * 0.19,
              borderRadius: size * 0.1,
              backgroundColor: '#C9605A',
            }}
          />
        </View>
      )}
      {kind === 'epi' && (
        <View
          style={[
            styles.spot,
            {
              width: size * 0.36,
              height: size * 0.36,
              borderRadius: size * 0.18,
              left: size * 0.23,
              backgroundColor: '#B08A3C',
            },
          ]}
        />
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  nativeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spot: {
    position: 'absolute',
  },
});
