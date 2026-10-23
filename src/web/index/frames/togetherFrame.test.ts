import { describe, expect, it } from 'vitest';
import { FIXTURES } from './figureFixtures';
import { shownCopy } from './frameCopy';
import { closestCollaborators, togetherFrameCopy } from './togetherFrame';

const people = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ username: `person${index}`, exchanges: 40 - index }));

const FACT = 'Gravity gathers scattered stars into galaxies. Good teams do too.';
const CLOSING = ['Their work answered yours all year. Quite the conversation.'];

describe('the together frame copy', () => {
  it('counts the builders, then says how many of them were closest', () => {
    expect(shownCopy(togetherFrameCopy({ uniqueCollaborators: 64, topCollaborators: people(9) }))).toEqual({
      headline: 'And you were never alone.',
      body: [[{ text: '64', key: true }, ' builders.'], ['Nine of them were with you the most.'], CLOSING],
      fact: FACT,
      caption: [['co_builders', '64']],
    });
  });

  it('says one of them was closest when only one person stands out', () => {
    expect(shownCopy(togetherFrameCopy({ uniqueCollaborators: 5, topCollaborators: people(1) })).body[1]).toEqual([
      'One of them was with you the most.',
    ]);
  });

  it('leaves out who was closest when everyone was, or when no one stood out', () => {
    const everyone = shownCopy(togetherFrameCopy({ uniqueCollaborators: 1, topCollaborators: people(1) }));
    expect(everyone.body).toEqual([[{ text: '1', key: true }, ' builder.'], CLOSING]);
    const nobody = shownCopy(togetherFrameCopy({ uniqueCollaborators: 12, topCollaborators: [] }));
    expect(nobody.body).toEqual([[{ text: '12', key: true }, ' builders.'], CLOSING]);
  });

  it('claims no company, and counts no zero, when public work names no one', () => {
    expect(shownCopy(togetherFrameCopy(FIXTURES.sparse.figures))).toEqual({
      headline: 'No co-builders show in your public work.',
      body: [],
      caption: [],
    });
  });

  it('writes the largest count with separators', () => {
    const copy = shownCopy(togetherFrameCopy(FIXTURES.maximum.figures));
    expect(copy.body[0]).toEqual([{ text: '342', key: true }, ' builders.']);
    expect(copy.body[1]).toEqual(['Nine of them were with you the most.']);
    expect(shownCopy(togetherFrameCopy({ uniqueCollaborators: 1_204, topCollaborators: [] })).caption).toEqual([
      ['co_builders', '1,204'],
    ]);
  });
});

describe('the closest collaborators read out instead of the orbit', () => {
  it('lists each person by name with their exchanges, closest first', () => {
    expect(
      closestCollaborators([
        { username: 'priya', exchanges: 1_038 },
        { username: 'marcus', exchanges: 1 },
      ]),
    ).toEqual({
      intro: 'Your closest collaborators, by exchanges:',
      people: ['priya, 1,038 exchanges', 'marcus, 1 exchange'],
    });
  });

  it('lists no one when public work names no one', () => {
    expect(closestCollaborators([])).toBeUndefined();
  });
});
