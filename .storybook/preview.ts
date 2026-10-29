import type { Preview } from '@storybook/vue3-vite';
import { h } from 'vue';
import { STORY_INKS } from '../src/web/index/palette';
import { replying } from './replying';
import './preview.css';

const preview: Preview = {
  parameters: {
    options: {
      // The frames in the order the homepage tells them, under their labels (storyFrames.ts).
      storySort: {
        order: [
          'Build Log',
          'Frames',
          [
            'Cover',
            'Blank page',
            'Multiply',
            'Reach',
            'Rhythm',
            'Lifted',
            'Together',
            'Personal bests',
            'Your mark',
            'Finale',
            'Your card',
          ],
          'Homepage story',
          'Components',
          'Service',
        ],
      },
    },
  },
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
    (story, { globals, args }) => {
      const treatment = args.treatment === 'new' ? 'new' : 'today';
      document.documentElement.classList.toggle('gl-dark', globals.theme === 'dark' || treatment === 'new');
      document.documentElement.dataset.treatment = treatment;
      for (const [name, value] of Object.entries(STORY_INKS)) document.documentElement.style.setProperty(name, value);
      return story();
    },
  ],
  beforeEach: replying,
  // Storybook's own render also passes a slot arg as a prop, which Vue puts on the element as an attribute.
  render: (args, { argTypes, component, id }) => {
    if (component === undefined) throw new Error(`${id} names no component and has no render of its own`);
    const isSlot = (name: string) => argTypes[name]?.table?.category === 'slots';
    const entries = () => Object.entries(args);

    return () =>
      h(
        component,
        Object.fromEntries(entries().filter(([name]) => !isSlot(name))),
        Object.fromEntries(
          entries()
            .filter(([name]) => isSlot(name))
            .map(([name, value]) => [name, typeof value === 'function' ? value : () => value]),
        ),
      );
  },
};

export default preview;
