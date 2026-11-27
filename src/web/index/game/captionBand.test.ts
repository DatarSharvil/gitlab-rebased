import { describe, expect, it } from 'vitest';
import { recordingCanvas, recordingCanvasOf } from '../../testing/recordingCanvas';
import { STORY_CONTEXT } from '../../testing/storyOf';
import { FIXTURES } from '../figureFixtures';
import { runPlan } from '../runPlan';
import { bandOf } from './captionBand';
import { drawPlay, surfaceFor } from './draw';
import { rgba, Vb } from './kitPalette';
import { LEVEL_PLANS } from './levelPlans';
import { atMoment } from './playLevel';

describe('the band behind a caption, in the game canvas', () => {
  it('covers the caption’s layout box in canvas pixels, rounded outward', () => {
    expect(bandOf({ left: 50, top: 96, width: 563, height: 324 }, { left: 0, top: 0 }, 2)).toEqual({
      x: 25,
      y: 48,
      w: 282,
      h: 162,
      alpha: 1,
    });
  });

  it('counts from where the canvas sits when the screen letterboxes it', () => {
    expect(bandOf({ left: 46, top: 30, width: 563, height: 200 }, { left: 4, top: 2 }, 3)).toEqual({
      x: 14,
      y: 9,
      w: 188,
      h: 67,
      alpha: 1,
    });
  });

  const levels = runPlan(FIXTURES.maximum.figures, STORY_CONTEXT).levels.map((story) => ({
    name: story.name,
    plan: LEVEL_PLANS[story.id],
    story,
  }));

  it.each(levels)(
    'draws on $name over everything the level draws, and under nothing but the runner, collectible and pickup',
    ({ plan, story }) => {
      const play = atMoment(plan.build(story, STORY_CONTEXT), 'payoff', plan.route(), { still: true });
      const { W, H } = play.view;
      const main = recordingCanvas(W, H);
      const live = recordingCanvas(W, H);
      const surface = { canvas: main.canvas, live: live.canvas, canvasOf: recordingCanvasOf, sprites: new Map() };
      play.band = { x: 10, y: 20, w: 200, h: 120, alpha: 1 };
      const level = play.level;
      let levelDrew = -1;
      let objectsDrew = -1;
      for (const hook of ['back', 'glow', 'fg', 'atm'] as const) {
        const drawn = level[hook];
        level[hook] = (frame) => {
          drawn(frame);
          levelDrew = main.drawn.length;
        };
      }
      const objects = level.live;
      level.live = (g, frame) => {
        objects(g, frame);
        objectsDrew = live.drawn.length;
      };
      drawPlay(surface, play);

      const band = main.drawn.findIndex(
        ({ call, args, fill }) => call === 'fillRect' && fill === rgba(Vb[0], 0.8) && args.join() === '10,20,200,120',
      );
      const carried = live.drawn.findLastIndex(({ call }) => call === 'clearRect');
      const above = main.drawn.slice(band + 1);
      expect({
        band: band >= 0,
        levelUnder: levelDrew <= band,
        objectsUnder: objectsDrew <= carried,
        runnerOver: live.drawn.length > carried + 1,
        onlyRunnerOver: above.every(
          ({ call, args, blend }) =>
            (call === 'drawImage' && args[0] === surface.live) || call === 'restore' || blend === 'lighter',
        ),
      }).toEqual({ band: true, levelUnder: true, objectsUnder: true, runnerOver: true, onlyRunnerOver: true });
    },
  );

  it('draws nothing for a caption that is not shown', () => {
    const [first] = levels;
    if (!first) throw new Error('the run has no level');
    const play = atMoment(first.plan.build(first.story, STORY_CONTEXT), 'payoff', first.plan.route(), { still: true });
    const main = recordingCanvas(play.view.W, play.view.H);
    play.band = null;
    drawPlay(surfaceFor(main.canvas, recordingCanvasOf, play.view.W, play.view.H), play);
    const whole = `0,0,${play.view.W},${play.view.H}`;
    expect(main.drawn.some(({ fill, args }) => fill === rgba(Vb[0], 0.8) && args.join() !== whole)).toBe(false);
  });
});
