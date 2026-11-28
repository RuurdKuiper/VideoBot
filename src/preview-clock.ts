import type { Shot } from './domain';
type Timing = Pick<Shot, 'timelineStart' | 'duration'>;
const epsilon = 1e-7;

// Cuts are stored as integer frame counts / fps. Adding two fractions can land
// just below the next start (0.6 + 0.7 < 1.3); this must never select a fallback shot.
export function previewShotIndex(shots: Timing[], time: number): number {
  if (!shots.length) return -1;
  let low = 0, high = shots.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (shots[mid].timelineStart <= time + epsilon) low = mid + 1; else high = mid;
  }
  return Math.max(0, low - 1);
}
export function advancePreview(shots: Timing[], index: number, time: number, delta: number, sourceEnded = false): number {
  const shot = shots[index];
  const boundary = shots[index + 1]?.timelineStart ?? shot.timelineStart + shot.duration;
  // Move to the exact next start, rather than recomputing it from float durations.
  return sourceEnded ? boundary : Math.min(boundary, Math.max(shot.timelineStart, time) + delta);
}
