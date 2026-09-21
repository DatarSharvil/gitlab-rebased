import tsParser from '@typescript-eslint/parser';
import prettier from 'eslint-config-prettier';
import vue from 'eslint-plugin-vue';
import vueParser from 'vue-eslint-parser';

// Biome lints a Vue template but knows nothing of reactivity. This covers that gap and nothing else.
export default [
  { ignores: ['public/**', 'tmp/**', 'dist/**', '.astro/**'] },
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: { parser: tsParser, ecmaVersion: 'latest', sourceType: 'module' },
    },
  },
  prettier,
  {
    rules: {
      // eslint-config-prettier misses this one, and it disagrees with Prettier's line breaking.
      'vue/first-attribute-linebreak': 'off',
      // A slot prop destructured only to keep it out of a v-bind rest object.
      'vue/no-unused-vars': ['error', { ignorePattern: '^_' }],
      'vue/no-setup-props-reactivity-loss': 'error',
      'vue/no-ref-object-reactivity-loss': 'error',
      'vue/no-undef-properties': 'error',
      'vue/no-unused-emit-declarations': 'error',
      'vue/no-template-target-blank': 'error',
      'vue/define-macros-order': 'error',
    },
  },
];
