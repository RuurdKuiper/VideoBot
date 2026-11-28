import { revise, type Project } from './domain';
import { reflow } from './timeline';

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
