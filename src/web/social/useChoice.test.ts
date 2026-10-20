import { expect, it } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useChoice } from './useChoice';

it('resets to everything once the choice is no longer offered, and stays there', async () => {
  const offered = ref(['all', 'acme/web']);
  const scope = effectScope();
  const choice = scope.run(() => useChoice(() => offered.value, 'all'));
  if (!choice) throw new Error('the scope refused to run');

  choice.value = 'acme/web';
  offered.value = ['all', 'acme'];
  await nextTick();

  expect(choice.value).toBe('all');

  offered.value = ['all', 'acme/web'];
  await nextTick();

  expect(choice.value).toBe('all');
  scope.stop();
});
