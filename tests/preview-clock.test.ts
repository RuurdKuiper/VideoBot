import { describe, expect, it } from 'vitest';
import { advancePreview, previewShotIndex } from '../src/preview-clock';

describe('film-level preview clock', () => {
  it('selects the adjacent shot at a floating-point cut instead of falling back to the last shot', () => {
    const shots = [{ timelineStart: 0, duration: .6 }, { timelineStart: .6, duration: .7 },
      { timelineStart: 1.3, duration: .8 }, { timelineStart: 2.1, duration: .9 }];
    expect(.6 + .7).toBeLessThan(1.3);
    expect(previewShotIndex(shots, .6 + .7)).toBe(2);
    expect(advancePreview(shots, 1, 1.29, .02)).toBe(1.3);
    expect(previewShotIndex(shots, 0)).toBe(0);
    expect(previewShotIndex([], 0)).toBe(-1);
  });
  it('crosses each frame-quantized cut exactly once without moving backwards or skipping a shot', () => {
    for (const fps of [24, 30, 60]) {
      let frames = 0;
      const shots = [18, 21, 22, 33, 77, 91, 2].map(length => {
        const timing = { timelineStart: frames / fps, duration: length / fps }; frames += length; return timing;
      });
      const total = shots.at(-1)!.timelineStart + shots.at(-1)!.duration, visited: number[] = [];
      let time = 0, steps = 0;
      while (time < total && steps++ < 2000) {
        const index = previewShotIndex(shots, time);
        if (visited.at(-1) !== index) visited.push(index);
        const next = advancePreview(shots, index, time, 1 / 60);
        expect(next).toBeGreaterThanOrEqual(time); time = next;
      }
      expect(time).toBe(total); expect(visited).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
  });
  it('advances to the next exact cut on native EOF and holds at the end of the film', () => {
    const shots = [{ timelineStart: 0, duration: 4 }, { timelineStart: 4, duration: .7 }];
    expect(advancePreview(shots, 0, 3.99, 0, true)).toBe(4);
    expect(advancePreview(shots, 1, 4.7, 1)).toBe(4.7);
    expect(previewShotIndex(shots, 4.7)).toBe(1);
  });
});
