const { withAndroidManifest, withAppBuildGradle } = require('expo/config-plugins');

const OPTIONAL_FEATURES = [
  'android.hardware.camera',
  'android.hardware.camera.any',
  'android.hardware.camera.autofocus',
  'android.hardware.camera.front',
];

const SIGNING_COMPAT_SNIPPET = `
    // Ensure maximum Android install compatibility across Android 7 through 16+
    signingConfigs.configureEach {
        enableV1Signing = true
        enableV2Signing = true
        enableV3Signing = true
    }
`;

/**
 * Ensures maximum install compatibility on older and modern Android devices:
 * - Marks camera hardware features as optional (required="false") so devices
 *   without autofocus or secondary cameras are never blocked from installing.
 * - Enables android:largeHeap="true" to avoid OOM crashes on 2-3 GB RAM phones
 *   when capturing or uploading high-resolution photos.
 * - Enables APK Signature Schemes v1, v2, and v3 on every signing config so
 *   both legacy Android 7-9 installers and modern OEM/Android 14-16 installers
 *   accept the sideloaded APK.
 */
module.exports = function withLegacyDeviceCompat(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;

    const app = manifest.application?.[0];
    if (app && app.$) {
      app.$['android:largeHeap'] = 'true';
    }

    if (!Array.isArray(manifest['uses-feature'])) {
      manifest['uses-feature'] = [];
    }

    for (const featureName of OPTIONAL_FEATURES) {
      const existing = manifest['uses-feature'].find(
        (item) => item?.$?.['android:name'] === featureName
      );
      if (existing) {
        existing.$['android:required'] = 'false';
      } else {
        manifest['uses-feature'].push({
          $: {
            'android:name': featureName,
            'android:required': 'false',
          },
        });
      }
    }

    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    if (
      mod.modResults.language === 'groovy' &&
      !mod.modResults.contents.includes('enableV3Signing = true')
    ) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /android\s*\{/,
        `android {${SIGNING_COMPAT_SNIPPET}`
      );
    }
    return mod;
  });

  return config;
};
