import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { assessQualityFrames } from '../src/quality';

function clip(name: string, start = 0, length = 2) {
  const bytes = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(start), '-i', 'tests/fixtures/quality/' + name + '.mp4',
    '-t', String(length), '-vf', 'fps=8,scale=96:54', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-']);
  const size = 96 * 54 * 4;
  return assessQualityFrames(Array.from({ length: bytes.length / size }, (_, i) => ({ time: start + i / 8,
    pixels: new Uint8ClampedArray(bytes.subarray(i * size, (i + 1) * size)) })), 96, 54);
}
describe('local capture-quality evidence', () => {
  it('separates controlled camera motion and records unknown rather than guessing', () => {
    const results = Object.fromEntries(['steady', 'smooth-pan', 'shaky', 'moving-subject', 'blurred', 'dark', 'overexposed']
      .map(name => [name, clip(name)]));
    expect(results.steady.motion).toBe('steady');
    expect(results['smooth-pan'].motion).not.toBe('unstable');
    expect(results['moving-subject'].motion).not.toBe('unstable');
    expect(results.shaky.motion).toBe('unstable');
    expect(results.blurred.clarity).toBeLessThan(results.steady.clarity!);
    expect(results.dark.exposure).toBeLessThan(.18);
    expect(results.overexposed.exposure).toBeLessThan(.25);
  });
  it('finds the stationary core between shaky ends', () => {
    const left = clip('shaky-ends-steady-middle'), core = clip('shaky-ends-steady-middle', 2), right = clip('shaky-ends-steady-middle', 4);
    expect(core.motion).toBe('steady');
    expect(left.motion).toBe('unstable');
    expect(right.motion).toBe('unstable');
    expect(core.score).toBeGreaterThan(left.score);
    expect(core.score).toBeGreaterThan(right.score);
  });
  it('does not infer stability or poor focus from a flat or isolated image', () => {
    const pixels = new Uint8ClampedArray(96 * 54 * 4).fill(128);
    const frames = Array.from({ length: 16 }, (_, i) => ({ time: i / 8, pixels }));
    expect(assessQualityFrames(frames, 96, 54)).toMatchObject({ motion: 'unknown', clarity: null, stability: null });
    expect(assessQualityFrames([frames[0]], 96, 54).motion).toBe('unknown');
  });
});
