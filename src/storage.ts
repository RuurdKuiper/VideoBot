import { openDB } from 'idb';
import { ProjectSchema, TechnicalQualitySchema, type Analysis, type Project, type TechnicalQuality } from './domain';
import { validateTimeline } from './timeline';

const database = () => openDB('videobot', 1, { upgrade(db) {
  db.createObjectStore('projects'); db.createObjectStore('analysis'); db.createObjectStore('music');
} });
function withoutSamples(project: Project): Project {
  return { ...project, assets: project.assets.map(({ samples: _samples, ...asset }) => asset),
    history: project.history.map(snapshot => ({ ...snapshot,
      ...(snapshot.removedAssets ? { removedAssets: snapshot.removedAssets.map(({ asset: { samples: _samples, ...asset }, index }) => ({ asset, index })) } : {}),
    })) };
}
export async function saveProject(project: Project) {
  const db = await database();
  const safe = withoutSamples(ProjectSchema.parse(project));
  await db.put('projects', safe, 'current'); db.close();
}
export async function loadProject(): Promise<Project | null> {
  const db = await database(); const data = await db.get('projects', 'current'); db.close();
  return data ? withoutSamples(ProjectSchema.parse(data)) : null;
}
export async function analysisCache(key: string, value?: Analysis): Promise<Analysis | undefined> {
  const db = await database();
  if (value) await db.put('analysis', value, key);
  const result = value ?? await db.get('analysis', key); db.close(); return result;
}
export async function technicalCache(id: string, value?: TechnicalQuality, profile: 'quick' | 'thorough' = 'thorough'): Promise<TechnicalQuality | undefined> {
  const db = await database(), key = (profile === 'quick' ? 'technical-v1-quick:' : 'technical-v1:') + id;
  try {
    if (value) await db.put('analysis', TechnicalQualitySchema.parse(value), key);
    const result = value ?? await db.get('analysis', key);
    return result ? TechnicalQualitySchema.parse(result) : undefined;
  } finally { db.close(); }
}
export async function musicFile(id: string, file?: File): Promise<File | undefined> {
  const db = await database();
  if (file) await db.put('music', file, id);
  const result = file ?? await db.get('music', id); db.close(); return result;
}
export async function clearLocalData() {
  const db = await database();
  for (const name of ['projects', 'analysis', 'music']) await db.clear(name);
  db.close();
}
export async function storageInfo(): Promise<StorageEstimate> {
  return navigator.storage?.estimate ? navigator.storage.estimate() : {};
}
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function exportProject(project: Project) {
  const safe = withoutSamples(ProjectSchema.parse(project));
  safe.assets = safe.assets.map(({ samples: _samples, ...asset }) => asset);
  safe.history = safe.history.map(snapshot => ({
    ...snapshot,
    ...(snapshot.removedAssets ? { removedAssets: snapshot.removedAssets.map(({ asset: { samples: _samples, ...asset }, index }) => ({ asset, index })) } : {}),
  }));
  downloadBlob(new Blob([JSON.stringify(safe)], { type: 'application/json' }),
    project.name.replace(/[^a-z0-9 _-]/gi, '').trim() + '.videobot.json');
}
export async function readProject(file: File): Promise<Project> {
  if (file.size > 150 * 1024 * 1024) throw new Error('This project file is too large (150 MB maximum).');
  const parsed = ProjectSchema.parse(JSON.parse(await file.text()));
  const errors = validateTimeline(parsed.shots, parsed.assets, parsed.settings.chronological);
  if (errors.length) throw new Error(errors.join(' '));
  return withoutSamples(parsed);
}
