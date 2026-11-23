import { describe, expect, it } from 'vitest';
import { DISCLOSURE_ITEM, DISCLOSURE_PANEL, disclosureItemClasses } from './disclosureDropdown';

describe('the disclosure dropdown', () => {
  it('draws GitLab’s dropdown panel: its background, border, radius and shadow', () => {
    expect(DISCLOSURE_PANEL).toContain('gl-bg-dropdown');
    expect(DISCLOSURE_PANEL).toContain('gl-border-dropdown');
    expect(DISCLOSURE_PANEL).toContain('gl-rounded-xl');
    expect(DISCLOSURE_PANEL).toContain('gl-shadow-lg');
  });

  it('sets its items in GitLab Sans, whatever the type around it', () => {
    expect(DISCLOSURE_PANEL).toContain('gl-font-regular');
  });

  it('marks the current item as a selected dropdown option, and no other', () => {
    expect(disclosureItemClasses(true)).toContain('bg-(--gl-dropdown-option-background-color-selected-default)');
    expect(disclosureItemClasses(false)).toBe(DISCLOSURE_ITEM);
  });
});
