import { describe, expect, it } from 'vitest';
import { loggableRef } from './loggable_ref';

describe('loggableRef', () => {
  it('names the absence rather than printing undefined', () => {
    expect(loggableRef(undefined, 'owner')).toBe('unknown');
    expect(loggableRef(null, 'owner')).toBe('unknown');
  });
});
