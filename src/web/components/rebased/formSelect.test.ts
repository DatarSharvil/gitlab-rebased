import { describe, expect, it } from 'vitest';
import { FORM_SELECT } from './formSelect';

describe('FORM_SELECT', () => {
  it('draws the GitLab form control: its background, border and radius', () => {
    expect(FORM_SELECT).toContain('gl-bg-control-default');
    expect(FORM_SELECT).toContain('gl-border-control');
    expect(FORM_SELECT).toContain('gl-rounded-lg');
  });

  it('rings itself on focus, and greys out when disabled', () => {
    expect(FORM_SELECT).toContain('focus-visible:gl-focus');
    expect(FORM_SELECT).toContain('disabled:gl-bg-control-disabled');
  });

  it('draws its own chevron in place of the browser’s', () => {
    expect(FORM_SELECT).toContain('gl-appearance-none');
  });
});
