import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { useOpenOnWide } from './useOpenOnWide';

let resize: Set<() => void>;
let fakeWindow: { innerWidth: number; addEventListener: unknown; removeEventListener: unknown };

async function resizeTo(width: number) {
  fakeWindow.innerWidth = width;
  for (const handler of [...resize]) handler();
  await nextTick();
}

const scopes: ReturnType<typeof effectScope>[] = [];

function panel() {
  const scope = effectScope();
  scopes.push(scope);
  const isOpen = scope.run(useOpenOnWide);
  if (!isOpen) throw new Error('the scope refused to run');
  return isOpen;
}

beforeEach(() => {
  resize = new Set();
  fakeWindow = {
    innerWidth: 1024,
    addEventListener: (type: string, handler: () => void) => {
      if (type === 'resize') resize.add(handler);
    },
    removeEventListener: (type: string, handler: () => void) => {
      if (type === 'resize') resize.delete(handler);
    },
  };
  // `sharedFlag` asks whether there is a browser at all before it reads or watches anything, and
  // the document is what it asks.
  vi.stubGlobal('document', {});
  vi.stubGlobal('window', fakeWindow);
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

describe('useOpenOnWide', () => {
  it('starts open on a wide viewport', () => {
    expect(panel().value).toBe(true);
  });

  it('starts closed on a narrow one', () => {
    fakeWindow.innerWidth = 375;

    expect(panel().value).toBe(false);
  });

  it('closes on the way to a narrow viewport and opens on the way back', async () => {
    const isOpen = panel();

    await resizeTo(375);
    expect(isOpen.value).toBe(false);

    await resizeTo(1024);
    expect(isOpen.value).toBe(true);
  });

  // The resize handler this replaced ran on every resize event, so a reader on a wide screen who
  // closed the panel had it forced open again by a drag of the window edge.
  it('leaves a panel the reader closed alone until the viewport crosses', async () => {
    const isOpen = panel();
    isOpen.value = false;

    await resizeTo(1000);
    expect(isOpen.value).toBe(false);

    await resizeTo(375);
    expect(isOpen.value).toBe(false);

    await resizeTo(1024);
    expect(isOpen.value).toBe(true);
  });
});
