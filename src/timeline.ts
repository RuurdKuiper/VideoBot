import { musicBriefScore } from './music';
import { assetTime, totalDuration, uid, type Asset, type Project, type Proposal, type Shot, type Story, type Track, type Settings } from './domain';
import { editorialFields, qualityDecision, usableWindows } from './quality';
import { suggestFraming } from './framing';

export function chronological(assets: Asset[]) {
  return [...assets].sort((a, b) => assetTime(a) - assetTime(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
export function musicBeats(track: Track | undefined, duration: number, offset = 0): number[] {
  if (!track) return [];
  const cycle = track.musicalDuration || track.duration;
  const base = track.beats.length ? track.beats : Array.from({ length: Math.ceil(cycle * track.bpm / 60) },
    (_, i) => track.firstBeatOffset + i * 60 / track.bpm);
  const beats: number[] = [];
  for (let loop = Math.floor(offset / cycle); loop * cycle < offset + duration + cycle; loop++) for (const b of base) {
    const t = b + loop * cycle - offset; if (t > 0 && t <= duration) beats.push(t);
  }
  return beats.sort((a, b) => a - b);
}
const styleFactor = (settings: Settings) => settings.editStyle === 'energetic' ? .75 : settings.editStyle === 'reflective' ? 1.25 : 1;
export function localStory(project: Project): Story {
  const settings = project.settings;
  let assets = project.assets.filter(a => a.included && a.status === 'ready' && usableWindows(a, settings).length);
  if (settings.chronological) assets = chronological(assets);
  const desired = Math.max(1, Math.ceil(settings.duration / (settings.averageShot * styleFactor(settings))));
  const score = (a: Asset) => Math.max(...usableWindows(a, settings).map(w => qualityDecision(a, w, settings).score));
  // Select strong takes in chronological coverage bins, rather than rewarding random visual change.
  const candidates = assets.length <= desired ? assets : Array.from({ length: desired }, (_, bin) =>
    assets.slice(Math.floor(bin * assets.length / desired), Math.floor((bin + 1) * assets.length / desired)).sort((a, b) => score(b) - score(a))[0]);
  assets = [...new Map([...candidates, ...assets.filter(a => a.mustUse)].map(a => [a.id, a])).values()];
  if (settings.chronological) assets = chronological(assets);
  const shots: Proposal[] = assets.map((a, i) => {
    const relevance = (start: number, end: number) => Math.max(0, ...(a.analysis?.highlights.filter(h => h.start >= start && h.end <= end).map(h => h.score) ?? []));
    const window = usableWindows(a, settings).sort((x, y) => y.score + relevance(y.start, y.end) * .25 - x.score - relevance(x.start, x.end) * .25)[0];
    const highlight = a.analysis?.highlights.filter(h => h.start >= window.start && h.end <= window.end).sort((x, y) => y.score - x.score)[0];
    const role: Proposal['role'] = i === 0 ? 'establish' : i === assets.length - 1 ? 'payoff' : a.kind === 'video' ? 'action' : 'detail';
    const roleLength = role === 'payoff' ? 8 : role === 'detail' ? settings.averageShot * .8 : settings.averageShot;
    return { assetId: a.id, start: highlight?.start ?? window.start, end: highlight?.end ?? window.end,
      duration: Math.max(1, roleLength * styleFactor(settings)), role, scale: 'unknown',
      usableIn: a.kind === 'video' ? window.start : null, usableOut: a.kind === 'video' ? window.end : null,
      eventIn: null, eventOut: null, candidateId: window.id, caption: a.analysis?.summary.slice(0, 100) || '',
      reason: a.mustUse ? 'A moment you asked to keep.' : 'Chronological coverage using an eligible capture window.' };
  });
  const third = Math.max(1, Math.ceil(assets.length / 3));
  return { title: project.name, summary: 'A chronological draft with a clear opening, varied moments, and an unhurried closing.',
    mood: assets.find(a => a.analysis)?.analysis?.mood ?? 'uplifting',
    chapters: ['The beginning', 'Along the way', 'One last look'].map((title, i) => ({ title,
      summary: ['Set the scene.', 'Explore the highlights.', 'End on a memorable moment.'][i],
      assetIds: assets.slice(i * third, (i + 1) * third).map(a => a.id),
    })).filter(c => c.assetIds.length), shots };
}
export const proposalsFromShots = (shots: Shot[]): Proposal[] => shots.filter(s => !s.locked).map(s => ({ assetId: s.assetId,
  start: s.sourceIn, end: s.sourceOut, duration: s.duration, caption: s.caption, reason: s.reason, ...editorialFields(s) }));

export function makeTimeline(project: Project, proposals: Proposal[], track?: Track, options: { preserveSelection?: boolean } = {}): { shots: Shot[]; notices: string[] } {
  const settings = project.settings, fps = settings.fps, notices: string[] = [];
  const assets = new Map(project.assets.filter(a => a.included && a.status === 'ready').map(a => [a.id, a]));
  const locked = project.shots.filter(s => s.locked && assets.has(s.assetId)), lockedAssets = new Set(locked.map(s => s.assetId));
  const counts = new Map<string, number>();
  for (const shot of locked) counts.set(shot.assetId, (counts.get(shot.assetId) ?? 0) + 1);
  const valid = proposals.filter(p => {
    const a = assets.get(p.assetId); if (!a) return false;
    if (lockedAssets.has(a.id) && p.end <= p.start && a.kind === 'video') return false;
    if (locked.some(s => s.assetId === a.id && (a.kind === 'photo'
      || (Math.abs(s.sourceIn - p.start) < .002 && Math.abs(s.sourceOut - p.end) < .002)))) return false;
    const count = counts.get(a.id) || 0;
    if (!options.preserveSelection && count >= settings.maxPerSource) return false;
    counts.set(a.id, count + 1); return a.kind === 'photo' || a.duration > 1 / fps;
  });
  if (!options.preserveSelection) for (const a of assets.values()) if (a.mustUse && !lockedAssets.has(a.id) && !valid.some(p => p.assetId === a.id)) {
    const w = usableWindows(a, settings).sort((a, b) => b.score - a.score)[0];
    if (w) valid.push({ assetId: a.id, start: w.start, end: w.end, duration: settings.averageShot, caption: '', reason: 'Must-use moment.',
      role: 'action', usableIn: a.kind === 'video' ? w.start : null, usableOut: a.kind === 'video' ? w.end : null, candidateId: w.id });
  }
  type Candidate = { shot: Shot; center: number; min: number; max: number; weight: number; minimum: number };
  const entries: Candidate[] = locked.map(shot => ({ shot: { ...shot }, center: (shot.sourceIn + shot.sourceOut) / 2,
    min: shot.sourceIn, max: shot.sourceOut, weight: shot.duration, minimum: shot.duration * fps }));
  const previousUsed = new Set<string>();
  for (const p of valid) {
    const a = assets.get(p.assetId)!;
    if (p.end < p.start) throw new Error('A proposed source interval is reversed.');
    const center = a.kind === 'video' ? Math.max(0, Math.min(a.duration, (p.start + p.end) / 2)) : 0;
    const previous = project.shots.filter(s => !s.locked && s.assetId === a.id && !previousUsed.has(s.id))
      .sort((x, y) => Math.abs((x.sourceIn + x.sourceOut) / 2 - center) - Math.abs((y.sourceIn + y.sourceOut) / 2 - center))[0];
    let min = 0, max = a.kind === 'video' ? a.duration : Infinity, candidateId = p.candidateId;
    if (options.preserveSelection && a.kind === 'video' && p.usableIn == null && p.usableOut == null) {
      min = p.start; max = p.end; // Legacy edits have no quality evidence beyond their selected trim.
    }
    if (!options.preserveSelection) {
      const windows = usableWindows(a, settings);
      const selected = windows.find(w => w.id === p.candidateId) ?? windows.sort((x, y) =>
        Math.abs((x.start + x.end) / 2 - center) - Math.abs((y.start + y.end) / 2 - center))[0];
      if (!selected) { notices.push('Some media was left out because its capture quality or resolution does not meet your preference. Mark it must-use or choose Include more in settings to override.'); continue; }
      candidateId = selected.id;
      if (a.kind === 'video') { min = selected.start; max = selected.end; }
    }
    if (a.kind === 'video') {
      if (p.usableIn != null) min = Math.max(min, p.usableIn);
      if (p.usableOut != null) max = Math.min(max, p.usableOut);
    }
    const protectedEvent = p.eventIn != null || p.eventOut != null;
    if (protectedEvent && (p.eventIn == null || p.eventOut == null || p.eventOut <= p.eventIn
      || p.eventIn < min - .001 || p.eventOut > max + .001 || a.kind !== 'video'))
      throw new Error('A protected action does not fit its usable source window. Inspect that moment or rewrite the story.');
    const minimum = protectedEvent ? Math.ceil((p.eventOut! - p.eventIn!) * fps - 1e-6)
      : Math.max(1, Math.min(Math.ceil(.6 * fps), Math.floor((max - min) * fps)));
    if (max <= min && a.kind === 'video') throw new Error('A selected shot has no usable source interval.');
    // Automatic stills have a useful hold limit; existing explicit holds retain their lengths.
    if (a.kind === 'photo' && (p.role || a.technical)) max = Math.max(p.duration, (p.role === 'payoff' ? 8 : p.role === 'detail' ? 4 : 6) * styleFactor(settings));
    if (previous) previousUsed.add(previous.id);
    const cropEvidence = previous?.framing && (options.preserveSelection || a.kind === 'photo' || (center >= previous.sourceIn && center <= previous.sourceOut)) ? previous.framing : undefined;
    const framing = previous && previous.framingMode !== 'auto' ? { fit: previous.fit, focalX: previous.focalX, focalY: previous.focalY, cropZoom: previous.cropZoom, cropFill: previous.cropFill,
      framingMode: previous.framingMode, framingReason: previous.framingReason }
      : suggestFraming(a, previous?.framingMode === 'auto' ? { ...settings, fit: 'auto' } : settings, cropEvidence);
    entries.push({ shot: { id: previous?.id ?? uid(), assetId: a.id, sourceIn: 0, sourceOut: 0, timelineStart: 0, duration: p.duration,
      caption: p.caption, reason: p.reason, locked: false, ...framing, motion: previous?.motion ?? settings.motion,
      volume: previous?.volume ?? settings.originalVolume, framing: cropEvidence, ...editorialFields(p), candidateId,
      ...(a.kind === 'video' ? { usableIn: min, usableOut: max } : {}) }, center, min, max, weight: p.duration, minimum });
  }
  if (!entries.length) throw new Error('No usable footage meets these settings. Try a lower resolution, mark a favorite as must-use, or choose Include more in quality preferences.');
  if (settings.chronological) entries.sort((a, b) => assetTime(assets.get(a.shot.assetId)!) - assetTime(assets.get(b.shot.assetId)!)
    || a.shot.assetId.localeCompare(b.shot.assetId) || a.center - b.center);
  else if (options.preserveSelection) {
    const order = new Map(project.shots.map((s, i) => [s.id, i]));
    entries.sort((a, b) => (order.get(a.shot.id) ?? Infinity) - (order.get(b.shot.id) ?? Infinity));
  }
  // Intersect overlapping ranges without moving protected actions or locked trims.
  for (const [id, asset] of assets) {
    if (asset.kind !== 'video') continue;
    const same = entries.filter(e => e.shot.assetId === id).sort((a, b) => a.center - b.center);
    for (let i = 1; i < same.length; i++) {
      const left = same[i - 1], right = same[i]; if (left.max <= right.min) continue;
      const lo = left.shot.locked ? left.shot.sourceOut : left.shot.eventOut ?? left.center;
      const hi = right.shot.locked ? right.shot.sourceIn : right.shot.eventIn ?? right.center;
      if (lo > hi + .001) throw new Error('Protected moments overlap in the same source. Choose separate moments or rewrite the story.');
      const boundary = Math.max(lo, Math.min(hi, (left.center + right.center) / 2));
      if (!left.shot.locked) left.max = Math.min(left.max, boundary);
      if (!right.shot.locked) right.min = Math.max(right.min, boundary);
    }
  }
  if (track?.sections.length) {
    const weights = entries.reduce((n, e) => n + e.weight, 0); let position = 0;
    for (const entry of entries) {
      const t = (position / weights * settings.duration + project.musicOffset) % (track.musicalDuration || track.duration);
      const section = [...track.sections].reverse().find(s => s.time <= t); position += entry.weight;
      if (section && !entry.shot.locked) entry.weight *= 1.25 - Math.max(0, Math.min(1, section.energy)) * .5;
    }
  }
  const requested = Math.round(Math.min(settings.duration, settings.maxDuration) * fps);
  const capacities = entries.map(e => e.shot.locked ? e.shot.duration * fps : Number.isFinite(e.max) ? Math.floor((e.max - e.min) * fps + 1e-6) : requested);
  if (entries.some((e, i) => capacities[i] + 1e-6 < e.minimum)) throw new Error('A usable source window is too short to preserve the selected action. Inspect that moment or rewrite the story.');
  const lengths = entries.map(e => e.shot.locked ? e.shot.duration * fps : e.minimum);
  const minimum = lengths.reduce((n, v) => n + v, 0), capacity = capacities.reduce((n, v) => n + v, 0);
  const target = Math.min(Math.max(requested, minimum), capacity);
  if (minimum > settings.maxDuration * fps + .01) throw new Error('Protected or locked moments exceed the duration ceiling. Increase the ceiling or shorten the selection.');
  if (target < requested) notices.push('The usable moments are shorter than your target. The film was kept shorter instead of extending into poor footage or padding photos.');
  if (minimum > requested) notices.push('Protected actions and locked shots need more time than the requested duration. Their lengths were preserved.');
  let remaining = Math.max(0, Math.floor(target - minimum + 1e-6));
  let active = entries.map((e, i) => e.shot.locked || lengths[i] >= capacities[i] ? -1 : i).filter(i => i >= 0);
  while (remaining > 0 && active.length) {
    const weights = active.reduce((n, i) => n + entries[i].weight, 0); let allocated = 0;
    for (const i of active) {
      const frames = Math.min(capacities[i] - lengths[i], Math.max(1, Math.floor(remaining * entries[i].weight / weights)));
      const assign = Math.min(frames, remaining - allocated); lengths[i] += assign; allocated += assign; if (allocated >= remaining) break;
    }
    remaining -= allocated; active = active.filter(i => lengths[i] < capacities[i]); if (!allocated) break;
  }
  const beats = musicBeats(track, target / fps, project.musicOffset); let frame = 0;
  entries.forEach((e, i) => {
    if (!e.shot.locked && i < entries.length - 1 && !entries[i + 1].shot.locked) {
      const desired = frame + lengths[i];
      const snapped = beats.map(t => Math.round(t * fps)).filter(b => Math.abs(b - desired) <= Math.min(fps * .45, lengths[i] * .2))
        .sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired))[0];
      if (snapped !== undefined) {
        const delta = snapped - desired;
        if (lengths[i] + delta >= e.minimum && lengths[i] + delta <= capacities[i]
          && lengths[i + 1] - delta >= entries[i + 1].minimum && lengths[i + 1] - delta <= capacities[i + 1]) {
          lengths[i] += delta; lengths[i + 1] -= delta;
        }
      }
    }
    if (!e.shot.locked) {
      const duration = lengths[i] / fps;
      const low = Math.max(e.min, e.shot.eventOut != null ? e.shot.eventOut - duration : e.min);
      const high = Math.min(e.max - duration, e.shot.eventIn ?? Infinity);
      if (low > high + .001) throw new Error('This timing would cut a protected action. Choose a longer shot.');
      e.shot.sourceIn = assets.get(e.shot.assetId)!.kind === 'photo' ? 0 : Math.max(low, Math.min(high, e.center - duration / 2));
      e.shot.sourceOut = e.shot.sourceIn + duration; e.shot.duration = duration;
      if (assets.get(e.shot.assetId)!.kind === 'video') { e.shot.usableIn = e.min; e.shot.usableOut = e.max; }
    }
    e.shot.timelineStart = frame / fps; frame += lengths[i];
  });
  const shots = entries.map(e => e.shot), errors = validateTimeline(shots, project.assets, settings.chronological);
  if (errors.length) throw new Error(errors.join(' '));
  return { shots, notices: [...new Set(notices)] };
}
export function reflow(shots: Shot[]): Shot[] {
  let t = 0; return shots.map(s => { const next = { ...s, timelineStart: t }; t += s.duration; return next; });
}
export function validateTimeline(shots: Shot[], assets: Asset[], chronologicalOrder = true): string[] {
  const errors: string[] = [], byId = new Map(assets.map(a => [a.id, a]));
  let end = 0, capture = -Infinity; const sourceEnds = new Map<string, number>();
  for (const shot of shots) {
    const a = byId.get(shot.assetId); if (!a) { errors.push('A shot references missing media.'); continue; }
    if (![shot.sourceIn, shot.sourceOut, shot.duration, shot.timelineStart].every(Number.isFinite)
      || shot.duration <= 0 || shot.sourceIn < 0 || Math.abs(shot.timelineStart - end) > .002) errors.push('Invalid shot timing or a gap in the timeline.');
    if (a.kind === 'video' && (shot.sourceOut > a.duration + .002 || Math.abs(shot.sourceOut - shot.sourceIn - shot.duration) > .002)) errors.push('A trim exceeds its source video.');
    if ((shot.usableIn != null && shot.sourceIn < shot.usableIn - .002) || (shot.usableOut != null && shot.sourceOut > shot.usableOut + .002 && a.kind === 'video'))
      errors.push('A trim leaves its assessed usable source window. Rewrite the story or choose another moment.');
    if ((shot.eventIn != null || shot.eventOut != null) && (shot.eventIn == null || shot.eventOut == null || shot.eventOut <= shot.eventIn
      || shot.sourceIn > shot.eventIn + .002 || shot.sourceOut < shot.eventOut - .002)) errors.push('A trim cuts a protected action or payoff.');
    if (chronologicalOrder && (assetTime(a) < capture || (a.kind === 'video' && shot.sourceIn < (sourceEnds.get(a.id) ?? -Infinity) - .002)))
      errors.push('The edit would break chronological order or reuse an overlapping moment.');
    capture = assetTime(a); sourceEnds.set(a.id, shot.sourceOut); end = shot.timelineStart + shot.duration;
  }
  if (totalDuration(shots) > 3600.01) errors.push('The timeline exceeds the supported one-hour limit.');
  return [...new Set(errors)];
}
type MusicPreference = { style?: Settings['editStyle']; duration?: number; brief?: string };
export function recommendTracks(tracks: Track[], mood: string, preference: MusicPreference = {}) {
  const synonyms: Record<string, string[]> = { calm: ['calm', 'reflective', 'acoustic', 'gentle'], reflective: ['reflective', 'emotional', 'calm', 'sunset'],
    uplifting: ['uplifting', 'travel', 'bright', 'hopeful'], joyful: ['joyful', 'upbeat', 'funk', 'happy'], adventurous: ['adventurous', 'adventure', 'energetic', 'active', 'travel'] };
  const target: Record<string, number> = { calm: .25, reflective: .3, uplifting: .6, joyful: .8, adventurous: .8 };
  const energy = Math.max(0, Math.min(1, (target[mood] ?? .5) + (preference.style === 'energetic' ? .15 : preference.style === 'reflective' ? -.15 : 0)));
  const score = (t: Track) => musicBriefScore(t, preference.brief) + (synonyms[mood] || [mood]).reduce((n, tag) => n + (t.moods.some(m => m.toLowerCase() === tag) ? .75 : 0), 0)
    - Math.abs(t.energy - energy) * 1.5 - (t.duration < (preference.duration ?? 0) ? .35 : 0)
    - Math.abs(t.bpm - (preference.style === 'energetic' ? 125 : preference.style === 'reflective' ? 85 : 105)) / 200 + (t.sections.length >= 3 ? .08 : 0);
  return [...tracks].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
}
export function musicReason(track: Track, mood: string, settings: Settings) {
  return track.title + ' fits the ' + mood + ' mood and ' + settings.editStyle + ' pacing (' + track.bpm + ' BPM). '
    + (track.duration >= settings.duration ? 'It covers the target length without looping.' : 'The soundtrack will loop with the film’s ending faded.')
    + (track.uploaded ? ' Uploaded music is ranked from its measured tempo and energy; its mood has not been listened to by AI.' : ' Chosen from the available soundtrack collection.');
}
