import { describe, expect, it } from 'vitest';
import { allowAvatarsFrom } from '../authorising/instancePolicy';
import { measured } from '../measuring/measurement';
import { allowImagesDrawnHere } from './drawnImages';
import { type AstroPolicy, recorded } from './pagePolicy';

const MEASURED_ENV = { REBASED_ONETRUST_DOMAIN_ID: '7f944245-c5cd-4eed-a90e-dd955adfdd08' };

const THE_SERVICES = 'https://gitlab.example.com';

const ELSEWHERE = 'https://gitlab.elsewhere.example';

const astros = () => {
  const inserted: string[] = [];
  const policy: AstroPolicy = {
    insertDirective: (directive) => inserted.push(directive),
    insertScriptResource: (entry) => inserted.push(`script ${JSON.stringify(entry)}`),
    insertStyleResource: (entry) => inserted.push(`style ${JSON.stringify(entry)}`),
    insertScriptHash: (entry) => inserted.push(`script hash ${JSON.stringify(entry)}`),
    insertStyleHash: (entry) => inserted.push(`style hash ${JSON.stringify(entry)}`),
  };

  return { policy, inserted };
};

const theHomePage = () => {
  const policy = recorded(astros().policy);

  allowAvatarsFrom(policy, THE_SERVICES);
  allowImagesDrawnHere(policy);
  measured(policy, MEASURED_ENV);
  return policy.record;
};

const aYear = (gatheredOn: string) => {
  const policy = recorded(astros().policy);

  measured(policy, MEASURED_ENV);
  allowAvatarsFrom(policy, THE_SERVICES, gatheredOn);
  allowImagesDrawnHere(policy);
  return policy.record;
};

describe('the policy a page records for the router', () => {
  it('is the same for the home page and a year gathered on the service’s instance, whatever order they insert in', () => {
    expect(aYear(THE_SERVICES)).toBe(theHomePage());
  });

  it('differs for a year gathered on another instance, whose images the home page refuses', () => {
    expect(aYear(ELSEWHERE)).not.toBe(theHomePage());
    expect(aYear(ELSEWHERE)).toContain(ELSEWHERE);
  });

  it('inserts everything it records into the page’s own policy', () => {
    const astro = astros();
    const policy = recorded(astro.policy);

    allowAvatarsFrom(policy, ELSEWHERE);
    policy.insertScriptHash('sha256-abc');

    expect(astro.inserted).toEqual([`img-src 'self' ${ELSEWHERE}`, 'script hash "sha256-abc"']);
  });
});
