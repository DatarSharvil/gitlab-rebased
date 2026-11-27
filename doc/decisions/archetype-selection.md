# How a subject's archetype is calculated and selected

**Status:** accepted
**Date:** 2026-11-23
**DRI:** @dmeister93
**Issue:** [#575](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues/575); amended by
[#615](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues/615),
[#618](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues/618),
[#613](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues/613) and
[#652](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues/652)

## Context

The archetype was the first match of a chain: reviewing more than twice what you write made a Guardian, more than
you write a Mentor, over 100 authored merge requests an Engine, adding more than twice what you remove a Pioneer,
removing more than you add a Refactorer, anything else an Artisan. The order and the fixed count decided more than
the year did: anyone over 100 who reviewed no more than they wrote stopped at Engine, and six archetypes were
decided on about two and a half measures.

The stored reports were out of reach for calibration, so the rule had to stand on a stated model of a typical year.

## Decision

`archetype()` in `src/web/index/archetype.ts` reads the subject's own figures and nothing else:

1. Each archetype has one signal, a ratio of two figures, and a typical value for it:

   | Archetype  | Signal                                         | Typical | Spread | Pseudo-count |
   | ---------- | ---------------------------------------------- | ------- | ------ | ------------ |
   | Guardian   | reviews per merge request opened               | 1.1     | 2.05   | 10           |
   | Mentor     | people per merge request opened or reviewed    | 0.3     | 1.7    | 40           |
   | Engine     | merged per active day                          | 0.55    | 2.15   | 20           |
   | Pioneer    | lines added per line removed                   | 2.2     | 1.5    | 400          |
   | Refactorer | share of merge requests removing more than add | 0.27    | 1.55   | 10           |
   | Artisan    | lines per merge request opened, fewer leans    | 120     | 1.9    | 10           |

2. Its lean is how many spreads the signal sits past typical:
   `±log((numerator / typical + pseudoCount) / (denominator + pseudoCount)) / log(spread)`. The pseudo-count adds
   that much typical activity, so a year with little in it reads as typical on everything and a handful of merge
   requests decides nothing.
3. The highest lean is the archetype. Where it is at or below zero, the year leans nowhere and reads as the
   Artisan: otherwise a year with one public comment would read as whichever lean the comment left at zero.
4. Withheld line counts leave the three signals that need none: the strongest of Guardian, Mentor and Engine, under
   the same rule.

`runPlan()` in `src/web/index/runPlan.ts` reads the archetype once, on the signals the year leans towards; every card
and level takes it from there. A year with a merge and no more than 40
comments, approvals, issues opened or closed and design changes per merge reads the signals above. Any other year, and
a private year, reads six signals from the year's contributions, under the same lean and the same rule:

| Archetype  | Signal                                                   | Typical | Spread | Pseudo-count |
| ---------- | -------------------------------------------------------- | ------- | ------ | ------------ |
| Guardian   | approvals per issue or merge request opened              | 0.363   | 2      | 9.07         |
| Mentor     | people per comment or approval                           | 0.0829  | 1.67   | 35.1         |
| Engine     | contributions per active day, pushes included            | 1.6     | 1.46   | 16.7         |
| Pioneer    | share of contributions opening an issue or merge request | 0.14    | 1.6    | 20           |
| Refactorer | share closing an issue or merge request, or merging one  | 0.063   | 1.6    | 17.4         |
| Artisan    | share that are design changes                            | 0.0215  | 1.35   | 17.4         |

A private year has none of them and reads as the Artisan.

The Refactorer counts merge requests, not lines (`shrinkingMRs`): on line totals it read the same figure as the
Pioneer from the other end, so one gained what the other lost, and one deleted vendored folder outweighed a year of
small removals.

The constants are absolute: the same for a GitLab engineer and a community contributor, with no population data
when a page renders. They were calibrated by search over a family of synthetic populations: a typical team, and that
team with each guess about it moved on its own (merge requests opened 50 to 160, reviews per merge request 0.7 to
1.4, active days 140 to 200, people per merge request 0.22 to 0.4, lines per merge request 35 to 70, lines added per
line removed 2 to 3). The model and the search are on
[`prototype/575-archetypes`](https://gitlab.com/gitlab-org/gitlab-rebased/-/tree/prototype/575-archetypes/src/web/index/archetypes-prototype).

The collaboration constants were searched the same way, over a typical collaboration year (80 contributions, 1.8 per
active day, 15% opening and 6% closing something, 0.4 approvals per thing opened, 0.1 people per comment or approval,
12% of people designers) and that year with each guess moved on its own. The model and the search are on
[`prototype/collaboration-archetypes`](https://gitlab.com/gitlab-org/gitlab-rebased/-/tree/prototype/collaboration-archetypes/src/web/index/collaboration-archetypes-prototype).

`archetype.test.ts` holds both calibrations with `src/web/testing/readerPopulation.ts`: every archetype between 8% and
30% of the typical team, and between 2% and 35% when any one guess is off. Beside it, four people per archetype one
might meet, each read as the archetype they are.

## Alternatives

- **Recalibrated thresholds on the chain.** The order still decides, and the shares swung hardest when the assumed
  population moved.
- **Strongest lean on the chain's own measures.** Guardian and Mentor share one axis, and Engine stays a count.
- **Relative, against the population being read.** Balanced by construction, but it needs population data at
  render time and a subject's archetype would change with who else ran.

## Consequences

- No fixed rule promises a ceiling on a population it was not calibrated on. Engine moves most with how busy a
  population is, from 2.5% where the typical person opens 50 merge requests to 30% at 160; moving every guess the
  same way at once puts one archetype past a third.
- Community contributors' thin years mostly read as Artisan or Mentor, and seldom as Guardian.
- The All archetypes panel on the card names each archetype's signal and the subject's figure on it, on the signals
  the archetype was read from, and explains this selection in a collapsible section.
- On collaboration signals the Artisan is the designers by construction: nearly every designer reads as one, and
  few others do. Its share is the share of designers, and no constant can calibrate it.

## Revisiting

When the stored reports can be read, run the rule over them and move the typical values to the medians measured,
keeping the rule's shape. The first to re-measure are the collaboration typicals, guessed with no team member's year
behind them, and the 40 collaborations per merge that decide which signals a year is read on. The Artisan's
collaboration share will read as the share of designers among those readers, not as a miscalibration. A failing share
test after a constant changes is the calibration speaking.
