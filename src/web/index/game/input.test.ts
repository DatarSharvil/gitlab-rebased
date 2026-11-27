import { describe, expect, it } from 'vitest';
import { controlFor, controlOf, letGoOfPointer, ownsKeys, scrollsThePage } from './input';

describe('controlOf', () => {
  it.each([
    ['ArrowLeft', 'left'],
    ['a', 'left'],
    ['A', 'left'],
    ['ArrowRight', 'right'],
    ['d', 'right'],
    ['ArrowUp', 'jump'],
    [' ', 'jump'],
    ['w', 'jump'],
    ['R', 'restart'],
    ['n', 'skip'],
    ['N', 'skip'],
    ['m', 'sound'],
    ['M', 'sound'],
  ])('reads %j as %s', (key, control) => {
    expect(controlOf(key)).toBe(control);
  });

  it('leaves every other key to the page', () => {
    expect([controlOf('Enter'), controlOf('Tab'), controlOf('s')]).toEqual([undefined, undefined, undefined]);
  });
});

describe('controlFor', () => {
  const press = (
    key: string,
    held: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {},
    tagName = 'BODY',
  ) =>
    controlFor({
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: { tagName } as unknown as EventTarget,
      ...held,
    });

  it('reads a bare key the way controlOf does', () => {
    expect([press('ArrowLeft'), press(' '), press('r')]).toEqual(['left', 'jump', 'restart']);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'] as const)('leaves a key held with %s to the browser', (modifier) => {
    const held = { [modifier]: true };
    expect([press('r', held), press('a', held), press('ArrowLeft', held)]).toEqual([undefined, undefined, undefined]);
  });

  it.each(['BUTTON', 'INPUT', 'A'])('leaves Space to a focused %s', (tagName) => {
    expect(press(' ', {}, tagName)).toBeUndefined();
  });

  it.each(['MAIN', 'CANVAS', 'HEADER', 'BODY'])('jumps on Space while a %s has focus', (tagName) => {
    expect(press(' ', {}, tagName)).toBe('jump');
  });

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('leaves N to a focused %s', (tagName) => {
    expect([press('n', {}, tagName), press('N', {}, tagName)]).toEqual([undefined, undefined]);
  });

  it.each(['BODY', 'CANVAS', 'BUTTON'])('skips on N while a %s has focus', (tagName) => {
    expect(press('n', {}, tagName)).toBe('skip');
  });

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('leaves M to a focused %s', (tagName) => {
    expect([press('m', {}, tagName), press('M', {}, tagName)]).toEqual([undefined, undefined]);
  });

  it.each(['BODY', 'CANVAS', 'BUTTON'])('turns the sound on or off on M while a %s has focus', (tagName) => {
    expect(press('m', {}, tagName)).toBe('sound');
  });
});

describe('scrollsThePage', () => {
  const press = (
    key: string,
    held: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {},
    tagName = 'BODY',
  ) =>
    scrollsThePage({
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: { tagName } as unknown as EventTarget,
      ...held,
    });

  it.each(['ArrowDown', 'PageDown', 'PageUp', 'Home', 'End'])('reads %s as a key the browser scrolls with', (key) => {
    expect(press(key)).toBe(true);
  });

  it('leaves the game’s own keys and every other key alone', () => {
    expect([press('ArrowUp'), press(' '), press('ArrowLeft'), press('Enter'), press('Tab')]).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'] as const)('leaves a key held with %s to the browser', (modifier) => {
    expect(press('ArrowDown', { [modifier]: true })).toBe(false);
  });

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('leaves the keys to a focused %s', (tagName) => {
    expect([press('ArrowDown', {}, tagName), press('End', {}, tagName)]).toEqual([false, false]);
  });
});

describe('letGoOfPointer', () => {
  const clicked = (detail: number) => {
    const button = { blurred: false, blur: () => (button.blurred = true) };
    letGoOfPointer({ detail, currentTarget: button as unknown as EventTarget });
    return button.blurred;
  };

  it('hands focus back to the game after a pointer click, so Space jumps rather than pressing the button again', () => {
    expect(clicked(1)).toBe(true);
  });

  it('keeps focus on a button pressed from the keyboard', () => {
    expect(clicked(0)).toBe(false);
  });
});

describe('ownsKeys', () => {
  it.each([
    ['BUTTON', true],
    ['INPUT', true],
    ['A', true],
    ['MAIN', false],
    ['CANVAS', false],
    ['HEADER', false],
  ])('reads a focused %s as owning its keys: %s', (tagName, owns) => {
    expect(ownsKeys({ tagName } as unknown as EventTarget)).toBe(owns);
  });

  it('reads no target as owning nothing', () => {
    expect(ownsKeys(null)).toBe(false);
  });
});
