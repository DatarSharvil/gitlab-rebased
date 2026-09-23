import { describe, expect, it } from 'vitest';
import { loggableRef } from './loggable_ref';

describe('loggableRef', () => {
  it("keeps the path in a log the run's owner reads", () => {
    expect(loggableRef('closed-group/closed-project', 'owner')).toBe('closed-group/closed-project');
  });

  it('withholds it from a log anybody else reads', () => {
    expect(loggableRef('closed-group/closed-project', 'other')).toBe('<withheld>');
  });

  it('withholds numeric and gid references too', () => {
    expect(loggableRef(42, 'other')).toBe('<withheld>');
    expect(loggableRef('gid://gitlab/Group/7', 'other')).toBe('<withheld>');
  });

  it('names the absence rather than printing undefined', () => {
    expect(loggableRef(undefined, 'owner')).toBe('unknown');
    expect(loggableRef(null, 'owner')).toBe('unknown');
  });
});
