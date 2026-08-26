import tsParser from '@typescript-eslint/parser';
import prettier from 'eslint-config-prettier';
import vue from 'eslint-plugin-vue';
import vueParser from 'vue-eslint-parser';

// Biome does the linting everywhere else. It cannot parse a Vue template, so no rule it has can
// ever fire inside one — this covers that gap and nothing else.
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
    },
  },
];
