import { revise, SettingsSchema, totalDuration, type Project, type Settings, type Story, type Track } from './domain';
import { makeTimeline, musicReason, proposalsFromShots, recommendTracks, reflow } from './timeline';
import { suggestFraming } from './framing';

export function selectSoundtrack(project: Project, story: Story, tracks: Track[]) {
  const suggested = story.soundtrack?.trackId;
  const chosen = project.musicChosenByUser ? tracks.find(t => t.id === project.musicId)
    : tracks.find(t => t.id === suggested) ?? recommendTracks(tracks, story.mood,
      { style: project.settings.editStyle, duration: project.settings.duration, brief: project.brief })[0];
  return { chosen, musicId: project.musicChosenByUser ? project.musicId : chosen?.id ?? null,
    musicReason: project.musicChosenByUser ? project.musicReason : chosen
      ? (suggested === chosen.id ? story.soundtrack?.reason : undefined) || musicReason(chosen, story.mood, project.settings) : '' };
}

export function applyProjectSettings(project: Project, value: Settings, track?: Track, refresh = false) {
  const settings = SettingsSchema.parse(value), old = project.settings;
  if (settings.duration > settings.maxDuration) throw new Error('Target duration must fit within the configured ceiling.');
  const changedTiming = settings.duration !== old.duration || settings.maxDuration !== old.maxDuration
    || settings.chronological !== old.chronological || settings.fps !== old.fps;
  let shots = project.shots.map(s => s.locked ? s : { ...s,
    ...(settings.fit !== old.fit || s.framingMode === 'auto' ? suggestFraming(project.assets.find(a => a.id === s.assetId)!,
      settings.fit !== old.fit ? settings : { ...settings, fit: 'auto' }, s.framing) : {}),
    motion: settings.motion !== old.motion ? settings.motion : s.motion,
    volume: settings.originalVolume !== old.originalVolume ? settings.originalVolume : s.volume });
  let notices: string[] = [];
  if ((changedTiming || refresh) && shots.length) {
    const result = makeTimeline({ ...project, shots, settings: { ...settings,
      duration: settings.duration !== old.duration ? settings.duration : Math.min(totalDuration(shots), settings.maxDuration) } },
    proposalsFromShots(shots), track, { preserveSelection: true });
    shots = result.shots; notices = result.notices;
  }
  return { project: revise(project, { settings, shots }, 'Apply updated settings'), notices };
}

export function retimeExistingEdit(project: Project, track?: Track) {
  if (!project.shots.length) return { shots: project.shots, notices: [] };
  return makeTimeline({ ...project, settings: { ...project.settings, duration: totalDuration(project.shots) } },
    proposalsFromShots(project.shots), track, { preserveSelection: true });
}

export function removeAsset(project: Project, id: string): Project {
  const index = project.assets.findIndex(a => a.id === id);
  if (index < 0) return project;
  const asset = project.assets[index];
  const storyUsesAsset = project.story?.shots.some(s => s.assetId === id)
    || project.story?.chapters.some(c => c.assetIds.includes(id));
  return revise(project, {
    assets: project.assets.filter(a => a.id !== id),
    shots: reflow(project.shots.filter(s => s.assetId !== id)),
    story: storyUsesAsset ? null : project.story,
  }, 'Remove media', { removedAssets: [{ asset, index }] });
}
