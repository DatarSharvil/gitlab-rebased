import type { Preview } from '@storybook/vue3-vite';
import { replying } from './replying';
import './preview.css';

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'GitLab’s light or dark tokens',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light', icon: 'sun' },
          { value: 'dark', title: 'Dark', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light' },
  decorators: [
    (story, { globals }) => {
      document.documentElement.classList.toggle('gl-dark', globals.theme === 'dark');
      return story();
    },
  ],
  beforeEach: replying,
};

export default preview;
