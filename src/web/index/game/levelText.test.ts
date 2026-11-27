import { describe, expect, it } from 'vitest';
import { DUO_CASES, FIXTURE_YEAR, FIXTURES, MOMENT_CASES, ROUTE_CASES } from '../figureFixtures';
import { linked, linkRuns, spoken } from '../phrases';
import { runPlan } from '../runPlan';
import { arrivalAnnouncement, captionOf, captionTitle, headlineLands, listed, unflown } from './levelText';

const bootOf = () => {
  const [first] = runPlan(FIXTURES.guardian.figures, {
    reader: FIXTURES.guardian.subject,
    gitlabYear: FIXTURE_YEAR,
  }).levels;
  if (!first) throw new Error('the run has no first level');
  return first;
};

describe('captionOf', () => {
  it('captions Boot with its arrival copy and no counter line until the terminal boots', () => {
    const caption = captionOf(bootOf(), false);
    expect(caption.counter).toEqual([]);
    expect(spoken(caption.body)).toMatch(
      /this is your year on GitLab, in .+ levels\. Reach the end to see what kind of builder you are\.$/,
    );
  });

  it('sets the body as one plain text, broken only where a link is', () => {
    const profile = 'https://gitlab.example/priya.raman';
    const caption = captionOf(
      { copy: { arrival: { headline: ['Hi'], body: [[...linked(profile, '@priya.raman'), ', hello.'], ['Bye.']] } } },
      false,
    );
    expect(linkRuns(caption.body)).toEqual([
      { href: profile, phrases: [{ text: '@priya.raman', key: false, dim: false }] },
      { phrases: [', hello. Bye.'] },
    ]);
    const canal = runPlan(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).levels.find(({ id }) => id === 'canal');
    if (!canal) throw new Error('no canal');
    expect(captionOf(canal, false).body).toEqual([
      'That’s how long a typical merge request of yours stays open. Each pipe holds some of your 34 changes.',
    ]);
    expect(spoken(caption.body)).toBe('@priya.raman, hello. Bye.');
  });

  it('prints the tally as one plain phrase, nothing in it set in bold', () => {
    const [line, ...rest] = captionOf(bootOf(), true).counter;
    expect({ plain: typeof line === 'string', rest }).toEqual({ plain: true, rest: [] });
  });

  it('prints the tally as the counter line once the level is done', () => {
    expect(spoken(captionOf(bootOf(), true).counter)).toMatch(
      /^mount runner · ok · link gitlab · ok · load fy\d\d · 36[56] days · ok$/,
    );
  });

  it("counts a counting level's objects in the counter line as they light, bundle and all", () => {
    const duo = runPlan(DUO_CASES.heavy, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).levels.find(
      ({ id }) => id === 'duo-bay',
    );
    if (!duo) throw new Error('no Duo bay');
    expect([spoken(captionOf(duo, false, 0).counter), spoken(captionOf(duo, true, 140).counter)]).toEqual([
      '0 of 140 reviewed with Duo, five per letter',
      '140 of 140 reviewed with Duo, five per letter',
    ]);
  });
});

describe('captionOf with a moment', () => {
  const boardwalk = () => {
    const found = runPlan(MOMENT_CASES.public, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).levels.find((level) => level.id === 'boardwalk');
    if (!found) throw new Error('the run has no Boardwalk');
    return found;
  };

  it('keeps the moment apart from the body, once the level is done, so a short screen can keep it alone', () => {
    const caption = captionOf(boardwalk(), true);
    expect({ body: spoken(caption.body), moment: spoken(caption.moment) }).toEqual({
      body: 'Every one of them merged. Behind you, the way is lit.',
      moment: 'The longest plank, “Ship the next piece of pajamas-adoption-scanner”, took 41 days to lay.',
    });
    expect(captionOf(boardwalk(), false).moment).toEqual([]);
  });

  it('sets the moment as one plain text around its linked title', () => {
    expect(captionOf(boardwalk(), true).moment).toEqual([
      'The longest plank, ',
      {
        text: '“Ship the next piece of pajamas-adoption-scanner”',
        key: false,
        dim: false,
        href: 'https://gitlab.example/gitlab-org/pajamas-adoption-scanner/-/merge_requests/1',
      },
      ', took 41 days to lay.',
    ]);
  });

  it('announces the arrival without the moment', () => {
    expect(arrivalAnnouncement(boardwalk())).toBe(
      `Level ${boardwalk().hud.number}, Boardwalk. You shipped 34 changes. Each one went through review and landed. One plank each, all the way across.`,
    );
  });
});

describe('captionOf on a counted level', () => {
  const firstLight = () => {
    const found = runPlan(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).levels.find((level) => level.id === 'first-light');
    if (!found) throw new Error('the run has no First light');
    return found;
  };

  it('counts what the runner has read so far until the moment lands', () => {
    expect(spoken(captionOf(firstLight(), false, 9).counter)).toBe('9 of 24 hours read');
  });

  it('sets the running number apart from the rest of the counter line', () => {
    expect(captionOf(firstLight(), false, 9).counter).toEqual([
      { text: '9', key: false, dim: false, running: true },
      ' of 24 hours read',
    ]);
  });

  it('sets no figure of the tally apart once the moment lands', () => {
    expect(captionOf(firstLight(), true, 24).counter.every((phrase) => typeof phrase === 'string')).toBe(true);
  });

  it('swaps the count for the tally once the moment lands', () => {
    expect(spoken(captionOf(firstLight(), true, 24).counter)).toBe('10 to 13 lit · your time');
  });
});

const guardianLevel = (id: string) => {
  const found = runPlan(FIXTURES.guardian.figures, {
    reader: FIXTURES.guardian.subject,
    gitlabYear: FIXTURE_YEAR,
  }).levels.find((level) => level.id === id);
  if (!found) throw new Error(`the run has no ${id}`);
  return found;
};

describe('captionOf on First commit', () => {
  it('names the first merge once in the finished caption', () => {
    const { headline, body, moment, counter } = captionOf(guardianLevel('first-commit'), true);
    const said = [headline, body, moment, counter].map(spoken).join(' ');
    expect(said.split('Ship the next piece of gitlab-rebased').length - 1).toBe(1);
  });
});

describe('headlineLands', () => {
  it('flashes the headline on landing only where the payoff changes it', () => {
    expect(['first-commit', 'boardwalk'].map((id) => headlineLands(guardianLevel(id)))).toEqual([false, true]);
  });
});

describe('captionTitle', () => {
  it('heads a sample place’s caption with the sample year, before the level’s name', () => {
    const { subject, figures } = ROUTE_CASES.private;
    const titles = runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }).levels.map(captionTitle);
    expect(titles.slice(0, 3)).toEqual(['Boot', 'Day one', 'Sample year · Boardwalk']);
    expect(titles.at(-1)).toBe('Your class');
  });

  it('heads a level of the reader’s own year with its name alone', () => {
    expect(captionTitle(bootOf())).toBe('Boot');
  });
});

describe('arrivalAnnouncement', () => {
  it('announces the level number, name and copy', () => {
    expect(arrivalAnnouncement(bootOf())).toMatch(/^Level 1, Boot\. Rebased \d{4}\. @.+, this is your year/);
  });

  it('leaves out the parts a level arrives without, rather than speaking empty sentences', () => {
    const yourClass = runPlan(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).levels.find(({ id }) => id === 'your-class');
    if (!yourClass) throw new Error('Your class is not in the run');
    expect(arrivalAnnouncement(yourClass)).toBe(`Level ${yourClass.hud.number}, Your class.`);
  });

  it('says a level is the sample’s, the HUD saying so only to the eye', () => {
    const { subject, figures } = ROUTE_CASES.private;
    const boardwalk = runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }).levels.find(
      ({ id }) => id === 'boardwalk',
    );
    if (!boardwalk) throw new Error('the sample has no Boardwalk');
    expect(arrivalAnnouncement(boardwalk)).toMatch(
      /^Level 3 of the sample year, Boardwalk\. This sample year shipped /,
    );
  });
});

describe('the list of what a level said', () => {
  const beacon = { id: 'beacon-0', text: 'gitlab · 4 changes' };

  it('lists an object the first time its toast is shown', () => {
    expect(listed([], beacon)).toEqual(beacon);
  });

  it('lists an object once, however often the runner comes back to it', () => {
    expect(listed([beacon], { ...beacon, text: 'gitlab · 4 changes' })).toBeUndefined();
  });

  it('carries the object’s link where it has one, and none where it has not', () => {
    const href = 'https://gitlab.com/gitlab-org/gitlab';

    expect(listed([], { ...beacon, href })).toEqual({ ...beacon, href });
    expect(listed([], { ...beacon, href: undefined })).not.toHaveProperty('href');
  });
});

describe('the lines that fly into the list', () => {
  const beacon = { id: 'beacon-0', text: 'gitlab · 4 changes', from: { left: 400, top: 300 } };
  const month = { id: 'month-3', text: 'Apr · 4 changes', from: { left: 500, top: 320 } };

  it('flies each line once, as it joins the list', () => {
    const flown = new Set<string>();

    expect(unflown(flown, [beacon])).toEqual([beacon]);
    expect(unflown(flown, [beacon, month])).toEqual([month]);
  });

  it('flies the lines again once the list was emptied, as a restart of the level does', () => {
    const flown = new Set<string>();
    unflown(flown, [beacon, month]);
    unflown(flown, []);

    expect(unflown(flown, [beacon])).toEqual([beacon]);
  });
});
