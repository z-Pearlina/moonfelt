// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/tests/*'],
  },
  {
    // Reanimated's shared values are made to be changed from gestures and frame callbacks.
    files: ['src/components/cat/CatView.tsx', 'src/components/home/**', 'src/components/felt/controls.tsx', 'src/app/home.tsx', 'src/app/play/**'],
    rules: { 'react-hooks/immutability': 'off' },
  },
]);
