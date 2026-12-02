const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL_FEATURES = [
  'android.hardware.camera',
  'android.hardware.camera.any',
  'android.hardware.camera.autofocus',
  'android.hardware.camera.front',
];

/**
 * Ensures maximum install compatibility on older and budget Android devices:
 * - Marks camera hardware features as optional (required="false") so devices
 *   without autofocus or secondary cameras are never blocked from installing.
 * - Enables android:largeHeap="true" to avoid OOM crashes on 2-3 GB RAM phones
 *   when capturing or uploading high-resolution photos.
 */
module.exports = function withLegacyDeviceCompat(config) {
  return withAndroidManifest(config, (mod) => {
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
};
