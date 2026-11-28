import { assetTime, revise, type Project, type Shot } from './domain';
import { editorialFields, qualityDecision, usableWindows } from './quality';
import { suggestFraming } from './framing';
import { validateTimeline } from './timeline';

export type Alternative = { id: string; assetId: string; sourceIn: number; sourceOut: number;
  usableIn: number | null; usableOut: number | null; score: number; summary: string; caption: string; kind: 'photo' | 'video' };
export function alternativeCandidates(project: Project, shotId: string, linked?: Set<string>): Alternative[] {
  const index = project.shots.findIndex(s => s.id === shotId), shot = project.shots[index];
  if (!shot) throw new Error('Select a shot first.');
  if (shot.locked) throw new Error('Unlock this shot before choosing an alternative.');
  const current = project.assets.find(a => a.id === shot.assetId)!;
  const others = project.shots.filter(s => s.id !== shot.id);
  const tried = project.history.filter(s => s.label === 'Choose alternative shot').slice(-8)
    .flatMap(s => s.shots.filter(old => old.id === shotId));
  const keepSource = current.mustUse && !others.some(s => s.assetId === current.id);
  const previous = project.shots[index - 1], next = project.shots[index + 1];
  const timeOf = (s: Shot) => assetTime(project.assets.find(a => a.id === s.assetId)!);
  const tags = new Set(current.analysis?.tags.map(t => t.toLowerCase()) ?? []);
  const result: Alternative[] = [];
  for (const asset of project.assets) {
    if (!asset.included || asset.status !== 'ready' || (linked && !linked.has(asset.id)) || (keepSource && asset.id !== current.id)) continue;
    const used = others.filter(s => s.assetId === asset.id);
    if (used.length >= project.settings.maxPerSource) continue;
    if (project.settings.chronological && ((previous && assetTime(asset) < timeOf(previous)) || (next && assetTime(asset) > timeOf(next)))) continue;
    if (asset.kind === 'photo' && (asset.id === current.id || tried.some(s => s.assetId === asset.id) || used.length || shot.duration > 10)) continue;
    for (const w of usableWindows(asset, project.settings)) {
      let ranges = [{ start: w.start, end: w.end }];
      if (asset.kind === 'video') {
        const forbidden = [...used, ...tried.filter(s => s.assetId === asset.id), ...(asset.id === current.id ? [shot] : [])];
        for (const s of forbidden) ranges = ranges.flatMap(r => s.sourceOut <= r.start || s.sourceIn >= r.end ? [r]
          : [{ start: r.start, end: Math.min(r.end, s.sourceIn) }, { start: Math.max(r.start, s.sourceOut), end: r.end }].filter(r => r.end > r.start));
        ranges = ranges.map(r => ({ start: Math.max(r.start, project.settings.chronological && previous?.assetId === asset.id ? previous.sourceOut : 0),
          end: Math.min(r.end, project.settings.chronological && next?.assetId === asset.id ? next.sourceIn : asset.duration) }))
          .filter(r => r.end - r.start >= shot.duration - .000001);
      }
      for (const r of ranges) {
        const h = asset.analysis?.highlights.filter(h => h.start >= r.start && h.end <= r.end).sort((a, b) => b.score - a.score)[0];
        const center = h ? (h.start + h.end) / 2 : (r.start + r.end) / 2;
        const sourceIn = asset.kind === 'photo' ? 0 : Math.max(r.start, Math.min(r.end - shot.duration, center - shot.duration / 2));
        const overlap = asset.analysis?.tags.filter(t => tags.has(t.toLowerCase())).length ?? 0;
        result.push({ id: asset.id + ':' + r.start.toFixed(6) + ':' + r.end.toFixed(6), assetId: asset.id, kind: asset.kind,
          sourceIn, sourceOut: sourceIn + shot.duration, usableIn: asset.kind === 'video' ? r.start : null, usableOut: asset.kind === 'video' ? r.end : null,
          score: qualityDecision(asset, w, project.settings).score + Math.min(.3, overlap * .1) + (asset.kind === current.kind ? .1 : 0),
          summary: asset.analysis?.summary ?? asset.name, caption: asset.analysis?.summary.slice(0, 100) ?? '' });
      }
    }
  }
  return result.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, 24);
}

export function replaceShot(project: Project, shotId: string, candidateId: string, reason: string, caption?: string, linked?: Set<string>): Project {
  const candidate = alternativeCandidates(project, shotId, linked).find(c => c.id === candidateId);
  if (!candidate) throw new Error('That alternative no longer fits the edit. Try again.');
  const old = project.shots.find(s => s.id === shotId)!, asset = project.assets.find(a => a.id === candidate.assetId)!;
  const replacement: Shot = { ...old, assetId: asset.id, sourceIn: candidate.sourceIn, sourceOut: candidate.sourceOut,
    usableIn: candidate.usableIn, usableOut: candidate.usableOut, eventIn: null, eventOut: null, candidateId,
    caption: (caption ?? candidate.caption).slice(0, 240), reason: reason.slice(0, 500), scale: 'unknown', framing: undefined,
    ...suggestFraming(asset, project.settings) };
  const shots = project.shots.map(s => s.id === shotId ? replacement : s);
  const errors = validateTimeline(shots, project.assets, project.settings.chronological);
  if (errors.length) throw new Error(errors.join(' '));
  const stillUsed = shots.some(s => s.assetId === old.assetId);
  const story = project.story ? { ...project.story,
    shots: shots.map(s => ({ assetId: s.assetId, start: project.assets.find(a => a.id === s.assetId)!.kind === 'photo' ? 0 : s.sourceIn,
      end: project.assets.find(a => a.id === s.assetId)!.kind === 'photo' ? 0 : s.sourceOut, duration: s.duration,
      caption: s.caption, reason: s.reason, ...editorialFields(s) })),
    chapters: project.story.chapters.map(c => ({ ...c, assetIds: c.assetIds.includes(old.assetId)
      ? [...new Set(c.assetIds.flatMap(id => id !== old.assetId ? [id] : stillUsed ? [id, asset.id] : [asset.id]))] : c.assetIds })),
  } : null;
  return revise(project, { shots, story }, 'Choose alternative shot');
}
