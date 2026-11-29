import type { Asset, Story } from './domain';

// Repair dangling references without another model request or changing the
// imported collection. Source bounds, protected actions and locks are still
// checked by the timeline builder before the result is committed.
export function recoverStory(story: Story, assets: Asset[]): { story: Story; notices: string[] } {
  const available = new Set(assets.filter(a => a.included && a.status === 'ready').map(a => a.id));
  const missing = new Set<string>();
  const usable = (id: string) => {
    if (available.has(id)) return true;
    missing.add(id); return false;
  };
  const shots = story.shots.filter(s => usable(s.assetId));
  const chapters = story.chapters.map(chapter => ({ ...chapter,
    assetIds: [...new Set(chapter.assetIds.filter(usable))] })).filter(c => c.assetIds.length);
  if (!shots.length) throw new Error('The proposed story has no usable shots. Your existing story and edit have been kept.');
  if (!missing.size) return { story, notices: [] };
  const skippedShots = story.shots.length - shots.length;
  return {
    story: { ...story, shots, chapters: chapters.length ? chapters : [{ title: story.title, summary: '',
      assetIds: [...new Set(shots.map(s => s.assetId))] }] },
    notices: ['Skipped ' + missing.size + ' unavailable media item' + (missing.size === 1 ? '' : 's')
      + (skippedShots ? ' and ' + skippedShots + ' proposed shot' + (skippedShots === 1 ? '' : 's') : '')
      + '. Kept the rest of the storyboard. Review the story text for references to skipped moments.'],
  };
}
