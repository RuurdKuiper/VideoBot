import { assetTime, totalDuration, uid, type Asset, type Project, type Proposal, type Shot, type Story, type Track } from './domain';

export function chronological(assets: Asset[]) {
  return [...assets].sort((a, b) => assetTime(a) - assetTime(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
export function musicBeats(track: Track | undefined, duration: number, offset = 0): number[] {
  if (!track) return [];
  const cycle = track.musicalDuration || track.duration;
  const base = track.beats.length ? track.beats : Array.from({ length: Math.ceil(cycle * track.bpm / 60) },
    (_, i) => track.firstBeatOffset + i * 60 / track.bpm);
  const beats: number[] = [];
  for (let loop = Math.floor(offset / cycle); loop * cycle < offset + duration + cycle; loop++) {
    for (const b of base) {
      const t = b + loop * cycle - offset;
      if (t > 0 && t <= duration) beats.push(t);
    }
  }
  return beats.sort((a, b) => a - b);
}
export function localStory(project: Project): Story {
  let assets = project.assets.filter(a => a.included && a.status === 'ready');
  if (project.settings.chronological) assets = chronological(assets);
  const desired = Math.max(1, Math.ceil(project.settings.duration / project.settings.averageShot));
  const must = assets.filter(a => a.mustUse);
  const candidates = assets.length <= desired ? assets : assets.filter((_, i) =>
    Array.from({ length: desired }, (_, j) => Math.round(j * (assets.length - 1) / Math.max(1, desired - 1))).includes(i));
  assets = [...new Map([...candidates, ...must].map(a => [a.id, a])).values()];
  if (project.settings.chronological) assets = chronological(assets);
  const shots = assets.map((a, i) => {
    const highlight = a.analysis?.highlights.slice().sort((x, y) => y.score - x.score)[0];
    return { assetId: a.id, start: highlight?.start ?? 0, end: highlight?.end ?? a.duration,
      duration: i === assets.length - 1 ? 8 : project.settings.averageShot,
      caption: a.analysis?.summary.slice(0, 100) || '',
      reason: a.mustUse ? 'A moment you asked to keep.' : 'Chronological coverage of your trip.' };
  });
  const third = Math.max(1, Math.ceil(assets.length / 3));
  return { title: project.name, summary: 'A chronological draft with room for your favorite moments.',
    mood: assets.find(a => a.analysis)?.analysis?.mood ?? 'uplifting',
    chapters: ['The beginning', 'Along the way', 'One last look'].map((title, i) => ({
      title, summary: ['Set the scene.', 'Explore the highlights.', 'End on a memorable moment.'][i],
      assetIds: assets.slice(i * third, (i + 1) * third).map(a => a.id),
    })).filter(c => c.assetIds.length), shots };
}

export function makeTimeline(project: Project, proposals: Proposal[], track?: Track): { shots: Shot[]; notices: string[] } {
  const settings = project.settings;
  const assets = new Map(project.assets.filter(a => a.included && a.status === 'ready').map(a => [a.id, a]));
  const locked = project.shots.filter(s => s.locked && assets.has(s.assetId));
  const lockedAssets = new Set(locked.map(s => s.assetId));
  const counts = new Map<string, number>();
  const valid = proposals.filter(p => {
    const a = assets.get(p.assetId);
    if (!a || lockedAssets.has(a.id)) return false;
    const count = counts.get(a.id) || 0;
    if (count >= settings.maxPerSource) return false;
    counts.set(a.id, count + 1);
    return a.kind === 'photo' || a.duration > 0.04;
  });
  for (const a of assets.values()) if (a.mustUse && !lockedAssets.has(a.id) && !valid.some(p => p.assetId === a.id)) {
    valid.push({ assetId: a.id, start: 0, end: a.duration, duration: settings.averageShot, caption: '', reason: 'Must-use moment.' });
  }
  type Candidate = { shot: Shot; center: number; min: number; max: number; weight: number };
  const previousUsed = new Set<string>();
  const entries: Candidate[] = [
    ...locked.map(shot => ({ shot: { ...shot }, center: (shot.sourceIn + shot.sourceOut) / 2,
      min: shot.sourceIn, max: shot.sourceOut, weight: shot.duration })),
    ...valid.map(p => {
      const a = assets.get(p.assetId)!;
      const center = a.kind === 'video' ? Math.max(0, Math.min(a.duration, (p.start + p.end) / 2)) : 0;
      const previous = project.shots.filter(s => !s.locked && s.assetId === a.id && !previousUsed.has(s.id))
        .sort((x, y) => Math.abs((x.sourceIn + x.sourceOut) / 2 - center) - Math.abs((y.sourceIn + y.sourceOut) / 2 - center))[0];
      if (previous) previousUsed.add(previous.id);
      return { shot: { id: previous?.id ?? uid(), assetId: a.id, sourceIn: 0, sourceOut: 0, timelineStart: 0, duration: p.duration,
        caption: p.caption, reason: p.reason, locked: false, fit: settings.fit,
        motion: settings.motion, volume: settings.originalVolume,
        ...(previous ? { fit: previous.fit, motion: previous.motion, volume: previous.volume } : {}) } as Shot,
      center, min: 0, max: a.kind === 'photo' ? Infinity : a.duration, weight: p.duration };
    }),
  ];
  if (!entries.length) throw new Error('Include at least one supported photo or video.');
  if (settings.chronological) entries.sort((a, b) => assetTime(assets.get(a.shot.assetId)!) - assetTime(assets.get(b.shot.assetId)!)
    || a.shot.assetId.localeCompare(b.shot.assetId) || a.center - b.center);
  if (track?.sections.length) {
    const weights = entries.reduce((n, e) => n + e.weight, 0);
    let position = 0;
    for (const entry of entries) {
      const t = (position / weights * settings.duration + project.musicOffset) % (track.musicalDuration || track.duration);
      const section = [...track.sections].reverse().find(s => s.time <= t);
      position += entry.weight;
      if (section && !entry.shot.locked) entry.weight *= 1.25 - Math.max(0, Math.min(1, section.energy)) * 0.5;
    }
  }
  // Partition reused sources into non-overlapping windows before allocating durations.
  for (const [id, asset] of assets) {
    if (asset.kind !== 'video') continue;
    const same = entries.filter(e => e.shot.assetId === id).sort((a, b) => a.center - b.center);
    same.forEach((e, i) => {
      if (e.shot.locked) return;
      e.min = i ? (same[i - 1].center + e.center) / 2 : 0;
      e.max = i < same.length - 1 ? (e.center + same[i + 1].center) / 2 : asset.duration;
    });
  }
  const fps = settings.fps;
  const lockedFrames = entries.reduce((n, e) => n + (e.shot.locked ? Math.round(e.shot.duration * fps) : 0), 0);
  const notices: string[] = [];
  const requested = Math.round(Math.min(settings.duration, settings.maxDuration) * fps);
  const capacities = entries.map(e => e.shot.locked ? Math.round(e.shot.duration * fps)
    : Number.isFinite(e.max) ? Math.floor((e.max - e.min) * fps + 1e-6) : requested);
  const target = Math.min(Math.max(requested, lockedFrames), capacities.reduce((a, b) => a + b, 0));
  if (target < requested) notices.push('The available footage is shorter than your target. Add photos or more footage to extend the film.');
  if (lockedFrames > requested) notices.push('Locked shots exceed the requested duration. Their lengths were preserved.');
  const lengths = entries.map(e => e.shot.locked ? Math.round(e.shot.duration * fps) : 0);
  let remaining = target - lockedFrames;
  let active = entries.map((e, i) => e.shot.locked ? -1 : i).filter(i => i >= 0);
  while (remaining > 0 && active.length) {
    const weights = active.reduce((n, i) => n + entries[i].weight, 0);
    let allocated = 0;
    for (const i of active) {
      const frames = Math.min(capacities[i] - lengths[i], Math.max(1, Math.floor(remaining * entries[i].weight / weights)));
      const assign = Math.min(frames, remaining - allocated);
      lengths[i] += assign; allocated += assign;
      if (allocated >= remaining) break;
    }
    remaining -= allocated;
    active = active.filter(i => lengths[i] < capacities[i]);
    if (!allocated) break;
  }
  const beats = musicBeats(track, target / fps, project.musicOffset);
  let frame = 0;
  entries.forEach((e, i) => {
    if (!e.shot.locked && i < entries.length - 1 && !entries[i + 1].shot.locked) {
      const next = entries[i + 1];
      const desired = frame + lengths[i];
      const near = beats.map(t => Math.round(t * fps)).filter(b =>
        Math.abs(b - desired) <= Math.min(fps * 0.45, lengths[i] * 0.2));
      const snapped = near.sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired))[0];
      if (snapped !== undefined) {
        const delta = snapped - desired;
        if (lengths[i] + delta > 0 && lengths[i] + delta <= capacities[i]
          && lengths[i + 1] - delta > 0 && lengths[i + 1] - delta <= capacities[i + 1] && !next.shot.locked) {
          lengths[i] += delta; lengths[i + 1] -= delta;
        }
      }
    }
    const duration = lengths[i] / fps;
    if (!e.shot.locked) {
      e.shot.sourceIn = assets.get(e.shot.assetId)!.kind === 'photo' ? 0
        : Math.max(e.min, Math.min(e.max - duration, e.center - duration / 2));
      e.shot.sourceOut = e.shot.sourceIn + duration;
    }
    e.shot.duration = duration;
    e.shot.timelineStart = frame / fps;
    frame += lengths[i];
  });
  const shots = entries.filter((_, i) => lengths[i] > 0).map(e => e.shot);
  const errors = validateTimeline(shots, project.assets, settings.chronological);
  if (errors.length) throw new Error(errors.join(' '));
  return { shots, notices };
}
export function reflow(shots: Shot[]): Shot[] {
  let t = 0;
  return shots.map(s => { const next = { ...s, timelineStart: t }; t += s.duration; return next; });
}
export function validateTimeline(shots: Shot[], assets: Asset[], chronologicalOrder = true): string[] {
  const errors: string[] = [];
  const byId = new Map(assets.map(a => [a.id, a]));
  let end = 0, capture = -Infinity;
  const sourceEnds = new Map<string, number>();
  for (const shot of shots) {
    const a = byId.get(shot.assetId);
    if (!a) { errors.push('A shot references missing media.'); continue; }
    if (![shot.sourceIn, shot.sourceOut, shot.duration, shot.timelineStart].every(Number.isFinite)
      || shot.duration <= 0 || shot.sourceIn < 0 || Math.abs(shot.timelineStart - end) > 0.002)
      errors.push('Invalid shot timing or a gap in the timeline.');
    if (a.kind === 'video' && (shot.sourceOut > a.duration + 0.002
      || Math.abs(shot.sourceOut - shot.sourceIn - shot.duration) > 0.002)) errors.push('A trim exceeds its source video.');
    if (chronologicalOrder && (assetTime(a) < capture || shot.sourceIn < (sourceEnds.get(a.id) ?? -Infinity) - 0.002))
      errors.push('The edit would break chronological order or reuse an overlapping moment.');
    capture = assetTime(a); sourceEnds.set(a.id, shot.sourceOut); end = shot.timelineStart + shot.duration;
  }
  if (totalDuration(shots) > 3600.01) errors.push('The timeline exceeds the supported one-hour limit.');
  return [...new Set(errors)];
}
export function recommendTracks(tracks: Track[], mood: string) {
  const synonyms: Record<string, string[]> = {
    calm: ['calm', 'reflective', 'acoustic', 'gentle'], reflective: ['reflective', 'emotional', 'calm', 'sunset'],
    uplifting: ['uplifting', 'travel', 'bright', 'hopeful'], joyful: ['joyful', 'upbeat', 'funk', 'happy'],
    adventurous: ['adventurous', 'adventure', 'energetic', 'active', 'travel'],
  };
  const target: Record<string, number> = { calm: 0.25, reflective: 0.3, uplifting: 0.6, joyful: 0.8, adventurous: 0.8 };
  const score = (t: Track) => (synonyms[mood] || [mood]).reduce((n, tag) => n + (t.moods.includes(tag) ? 1 : 0), 0)
    - Math.abs(t.energy - (target[mood] ?? 0.5));
  return [...tracks].sort((a, b) => score(b) - score(a));
}
