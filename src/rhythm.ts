import type { Track } from './domain';

export type MusicMarker = { time: number; kind: 'beat' | 'subdivision'; strength: number;
  evidence: 'tracked' | 'onset' | 'interpolated' | 'estimated' | 'manual' };

// Read annotations only. No audio decoding or feature analysis occurs here.
export function musicMarkers(track: Track | undefined, duration: number, offset = 0): MusicMarker[] {
  if (!track || track.rhythm?.mode === 'unmetered' || duration <= 0) return [];
  const cycle = track.musicalDuration || track.duration;
  const beats = track.beats.length ? track.beats : Array.from({ length: Math.ceil(cycle * track.bpm / 60) }, (_, i) => track.firstBeatOffset + i * 60 / track.bpm);
  const tracked = track.rhythm?.mode === 'tracked' && track.rhythm.beatStrengths.length === beats.length;
  const base: MusicMarker[] = beats.map((time, i) => ({ time, kind: 'beat', strength: tracked ? track.rhythm!.beatStrengths[i] : .5,
    evidence: tracked ? 'tracked' : track.rhythm?.mode === 'manual' ? 'manual' : 'estimated' }));
  const subdivisions = tracked ? track.rhythm!.subdivisions : beats.slice(1).flatMap((b, i) => {
    const gap = b - beats[i]; return gap >= .25 && gap <= 1.5 ? [{ time: (b + beats[i]) / 2, strength: 0, evidence: 'interpolated' as const }] : [];
  });
  base.push(...subdivisions.map(s => ({ ...s, kind: 'subdivision' as const })));
  const result: MusicMarker[] = [];
  for (let loop = Math.floor(offset / cycle); loop * cycle < offset + duration; loop++) for (const marker of base) {
    const time = marker.time + loop * cycle - offset;
    if (time > 0 && time <= duration) result.push({ ...marker, time });
  }
  return result.sort((a, b) => a.time - b.time);
}

export function chooseCutFrame(markers: MusicMarker[], desired: number, options: {
  fps: number; tolerance: number; min: number; max: number; major?: boolean;
}): number | undefined {
  const candidates = markers.map(marker => {
    const frame = Math.round(marker.time * options.fps);
    const preference = marker.kind === 'subdivision' ? (marker.evidence === 'onset' ? .045 : .085) * (options.major ? 1.5 : 1)
      : .035 * (1 - marker.strength);
    return { frame, cost: Math.abs(frame - desired) / options.fps + preference };
  }).filter(c => c.frame >= options.min && c.frame <= options.max && Math.abs(c.frame - desired) <= options.tolerance);
  return candidates.sort((a, b) => a.cost - b.cost || a.frame - b.frame)[0]?.frame;
}
