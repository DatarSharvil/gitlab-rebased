import { describe, expect, it } from 'vitest';
import { stripMarkupOpeners } from './strip_markup';

const injection = '<img src=x onerror=alert(1)>';

describe('stripMarkupOpeners', () => {
  it('removes the opener from a string nested in arrays and objects', () => {
    const { value } = stripMarkupOpeners({ users: [{ profile: { jobTitle: injection } }] });

    expect(value.users[0].profile.jobTitle).toBe('img src=x onerror=alert(1)>');
  });

  it('keeps > and & and the quotes, which cost real data and close nothing', () => {
    const { value, count } = stripMarkupOpeners({ bio: `Maintainer of Vec<T> & "friends" — it's me` });

    expect(value.bio).toBe(`Maintainer of VecT> & "friends" — it's me`);
    expect(count).toBe(1);
  });

  it('removes every opener in a string, not just the first', () => {
    const { value, count } = stripMarkupOpeners({ title: `<b>bold</b> and <i>italic</i>` });

    expect(value.title).toBe('b>bold/b> and i>italic/i>');
    expect(count).toBe(1);
  });

  it('is idempotent, because the network graph reads its own output back off disk', () => {
    const once = stripMarkupOpeners({ title: injection }).value;
    const twice = stripMarkupOpeners(once);

    expect(twice.value).toEqual(once);
    expect(twice.count).toBe(0);
  });

  it('reports the field, not the record, so a poisoned dataset cannot choose the log volume', () => {
    const { fields, count } = stripMarkupOpeners({
      users: [{ jobTitle: injection }, { jobTitle: injection }, { jobTitle: injection }],
    });

    expect(fields).toEqual(['users[].jobTitle']);
    expect(count).toBe(3);
  });

  it('names every distinct field that fired', () => {
    const { fields } = stripMarkupOpeners({ users: [{ bio: injection, jobTitle: injection }] });

    expect([...fields].sort()).toEqual(['users[].bio', 'users[].jobTitle']);
  });

  it('leaves a clean record structurally identical, and says it did nothing', () => {
    const record = {
      title: 'An ordinary title',
      count: 7,
      merged: true,
      author: null,
      reviewers: ['alice', 'bob'],
      nested: { deep: [{ path: 'src/node/etl_processor.ts' }] },
    };

    const { value, fields, count } = stripMarkupOpeners(record);

    expect(value).toEqual(record);
    expect(fields).toEqual([]);
    expect(count).toBe(0);
  });

  it('preserves a key whose value is undefined, so an optional field stays absent rather than null', () => {
    const { value } = stripMarkupOpeners({ groupFullPath: undefined, title: injection });

    expect('groupFullPath' in value).toBe(true);
    expect(value.groupFullPath).toBeUndefined();
  });

  // The walk rebuilds any object with own enumerable keys, which is what reaches JSON.stringify and
  // what a z.object() accepts. Recursing only into literals would let this one through unstripped.
  it('strips a string held by something that is not an object literal', () => {
    class Record {
      constructor(public title: string) {}
    }

    const { value, count } = stripMarkupOpeners({ record: new Record(injection) });

    expect(value.record.title).toBe('img src=x onerror=alert(1)>');
    expect(count).toBe(1);
  });

  it('walks a top-level array', () => {
    const { value, fields } = stripMarkupOpeners([{ title: injection }]);

    expect(value[0].title).toBe('img src=x onerror=alert(1)>');
    expect(fields).toEqual(['[].title']);
  });
});
