import { describe, expect, it } from 'vitest';
import { publishedCorpus } from '~/cli/published_data_double';
import { savedSet } from './provenance';

describe('a record set saved', () => {
  it('is refused carrying private work, naming where', () => {
    expect(() => savedSet({ username: 'alice', year: '2026' }, 'issues', publishedCorpus.issues, 1)).toThrow(
      'a record set carries private work, in issues.privateIssues',
    );
  });
});
