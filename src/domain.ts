import { z } from 'zod';

export const VERSION = 1;
export const uid = () => crypto.randomUUID();
export type Stage = 'import' | 'analysis' | 'story' | 'music' | 'edit' | 'export';
export const stages: Stage[] = ['import', 'analysis', 'story', 'music', 'edit', 'export'];
export const SettingsSchema = z.object({
  duration: z.number().min(3).max(3600), maxDuration: z.number().min(3).max(3600),
  resolution: z.number().int().min(240).max(2160), fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
  aspect: z.enum(['landscape', 'portrait', 'square']), chronological: z.boolean(),
  averageShot: z.number().min(1).max(20), maxPerSource: z.number().int().min(1).max(10),
  captions: z.boolean(), motion: z.boolean(), fit: z.enum(['auto', 'contain', 'cover', 'blur']),
  musicVolume: z.number().min(0).max(1), originalVolume: z.number().min(0).max(1),
  fade: z.number().min(0).max(5), budget: z.number().min(0).max(100),
  samples: z.number().int().min(2).max(12),
  analysisDepth: z.enum(['quick', 'thorough']).default('thorough'),
  analysisConcurrency: z.number().int().min(0).max(6).default(0),
  visionModel: z.string().min(1).max(100), plannerModel: z.string().min(1).max(100),
  visionInputPrice: z.number().min(0), visionOutputPrice: z.number().min(0),
  plannerInputPrice: z.number().min(0), plannerOutputPrice: z.number().min(0),
  editStyle: z.enum(['cinematic', 'energetic', 'reflective']).default('cinematic'),
  qualityPreference: z.enum(['balanced', 'strict', 'inclusive']).default('balanced'),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const defaults: Settings = {
  duration: 60, maxDuration: 300, resolution: 1080, fps: 30, aspect: 'landscape',
  chronological: true, averageShot: 5, maxPerSource: 3, captions: false, motion: true,
  fit: 'auto', musicVolume: 0.65, originalVolume: 0.3, fade: 1.5, budget: 1,
  samples: 4, visionModel: 'gpt-6-luna', plannerModel: 'gpt-6.2-sol',
  visionInputPrice: 0.1, visionOutputPrice: 0.5, plannerInputPrice: 2, plannerOutputPrice: 10,
  editStyle: 'cinematic', qualityPreference: 'balanced', analysisDepth: 'thorough', analysisConcurrency: 0,
};
export const QualityWindowSchema = z.object({
  id: z.string(), start: z.number().min(0), end: z.number().min(0),
  clarity: z.number().min(0).max(1).nullable(), exposure: z.number().min(0).max(1),
  stability: z.number().min(0).max(1).nullable(), confidence: z.number().min(0).max(1),
  motion: z.enum(['steady', 'smooth', 'unstable', 'unknown']),
  score: z.number().min(0).max(1), reasons: z.array(z.string()),
  validPairs: z.number().int().min(0), totalPairs: z.number().int().min(0),
});
export const TechnicalQualitySchema = z.object({
  profile: z.enum(['quick', 'thorough']).optional(),
  version: z.literal(1), inspectedFrames: z.number().int().min(0),
  windows: z.array(QualityWindowSchema).max(40),
});
export type QualityWindow = z.infer<typeof QualityWindowSchema>;
export type TechnicalQuality = z.infer<typeof TechnicalQualitySchema>;
export const RoleSchema = z.enum(['establish', 'action', 'detail', 'reaction', 'payoff', 'ambience']);
export const ScaleSchema = z.enum(['wide', 'medium', 'close', 'mixed', 'unknown']);
export const EditorialFields = {
  role: RoleSchema.nullish(), scale: ScaleSchema.nullish(),
  usableIn: z.number().min(0).nullish(), usableOut: z.number().min(0).nullish(),
  eventIn: z.number().min(0).nullish(), eventOut: z.number().min(0).nullish(),
  candidateId: z.string().nullish(),
};
export const HighlightSchema = z.object({
  start: z.number().min(0), end: z.number().min(0), description: z.string().max(500),
  score: z.number().min(0).max(1),
});
export const PreserveReasonSchema = z.enum(['none', 'essential_action', 'essential_subjects']);
export const FramingSchema = z.object({
  mode: z.enum(['preserve', 'subject']),
  x: z.number().min(0).max(1), y: z.number().min(0).max(1),
  width: z.number().min(0).max(1), height: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1), consistency: z.enum(['consistent', 'unknown']),
  reason: z.string().max(400),
  focusX: z.number().min(0).max(1).optional(), focusY: z.number().min(0).max(1).optional(),
  preserveReason: PreserveReasonSchema.optional(),
  cropFill: z.number().min(0).max(1).optional(),
  cropAspect: z.enum(['landscape', 'portrait', 'square']).optional(),
});
export type Framing = z.infer<typeof FramingSchema>;
export const FramingResponseSchema = FramingSchema.omit({ cropAspect: true }).extend({
  focusX: z.number().min(0).max(1), focusY: z.number().min(0).max(1), preserveReason: PreserveReasonSchema,
  cropFill: z.number().min(0).max(1),
});
export const AnalysisSchema = z.object({
  summary: z.string().max(1500), tags: z.array(z.string().max(80)).max(15),
  mood: z.enum(['calm', 'uplifting', 'adventurous', 'joyful', 'reflective']),
  quality: z.number().min(0).max(1), highlights: z.array(HighlightSchema).max(12),
  framing: FramingSchema.optional(),
});
export const AnalysisResponseSchema = AnalysisSchema.extend({ framing: FramingResponseSchema,
  summary: z.string().max(400), tags: z.array(z.string().max(60)).max(8),
  highlights: z.array(HighlightSchema.extend({ description: z.string().max(180) })).max(3),
});
export type Analysis = z.infer<typeof AnalysisSchema> & { key: string; model: string; refined?: boolean };
export type Sample = { time: number; image: string; quality: number };
export const AssetSchema = z.object({
  id: z.string(), name: z.string().max(1024), size: z.number().nonnegative(),
  lastModified: z.number(), kind: z.enum(['photo', 'video']),
  width: z.number().positive(), height: z.number().positive(), duration: z.number().nonnegative(),
  firstTimestamp: z.number(), captureDate: z.string().nullable(),
  dateSource: z.enum(['capture', 'container', 'file', 'manual']),
  included: z.boolean(), mustUse: z.boolean(), status: z.enum(['ready', 'unsupported']),
  issue: z.string().optional(), thumbnail: z.string(), hasAudio: z.boolean(),
  codec: z.string().optional(), rotation: z.number().optional(), hdr: z.boolean().optional(),
  analysis: AnalysisSchema.extend({ key: z.string(), model: z.string(), refined: z.boolean().optional() }).optional(),
  samples: z.array(z.object({ time: z.number(), image: z.string(), quality: z.number() })).optional(),
  technical: TechnicalQualitySchema.optional(),
});
export type Asset = z.infer<typeof AssetSchema>;
export const ProposalSchema = z.object({
  assetId: z.string(), start: z.number().min(0), end: z.number().min(0),
  duration: z.number().positive().max(300), caption: z.string().max(240), reason: z.string().max(500),
  ...EditorialFields,
});
export type Proposal = z.infer<typeof ProposalSchema>;
export const StorySchema = z.object({
  title: z.string().max(160), summary: z.string().max(3000),
  mood: z.enum(['calm', 'uplifting', 'adventurous', 'joyful', 'reflective']),
  chapters: z.array(z.object({ title: z.string().max(160), summary: z.string().max(500), assetIds: z.array(z.string()) })).max(30),
  shots: z.array(ProposalSchema).max(300),
  soundtrack: z.object({ trackId: z.string().nullable(), reason: z.string().max(800) }).optional(),
});
export type Story = z.infer<typeof StorySchema>;
export const StoryResponseSchema = StorySchema.extend({
  shots: z.array(ProposalSchema.extend({
    role: RoleSchema, scale: ScaleSchema,
    usableIn: z.number().min(0).nullable(), usableOut: z.number().min(0).nullable(),
    eventIn: z.number().min(0).nullable(), eventOut: z.number().min(0).nullable(),
    candidateId: z.string().nullable(),
  })).max(300),
  soundtrack: z.object({ trackId: z.string().nullable(), reason: z.string().max(800) }),
});
export const ShotSchema = z.object({
  id: z.string(), assetId: z.string(), sourceIn: z.number().min(0), sourceOut: z.number().min(0),
  timelineStart: z.number().min(0), duration: z.number().positive(),
  caption: z.string().max(240), reason: z.string().max(500), locked: z.boolean(),
  fit: z.enum(['contain', 'cover', 'blur']), motion: z.boolean(), volume: z.number().min(0).max(1),
  ...EditorialFields,
  focalX: z.number().min(0).max(1).optional(), focalY: z.number().min(0).max(1).optional(),
  cropZoom: z.number().min(1).max(3).optional(), cropFill: z.number().min(0).max(1).optional(),
  framingMode: z.enum(['auto', 'manual']).optional(), framingReason: z.string().max(600).optional(),
  framing: FramingSchema.optional(),
});
export type Shot = z.infer<typeof ShotSchema>;
export const RhythmSchema = z.object({
  version: z.string().max(80), mode: z.enum(['tracked', 'estimated', 'manual', 'unmetered']), method: z.string().max(400),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/).optional(), confidence: z.number().min(0).max(1),
  beatStrengths: z.array(z.number().min(0).max(1)).max(30000),
  subdivisions: z.array(z.object({ time: z.number().min(0), strength: z.number().min(0).max(1), evidence: z.enum(['onset', 'interpolated']) })).max(30000),
  tempo: z.array(z.object({ time: z.number().min(0), bpm: z.number().min(30).max(240) })).max(10000),
});
export const TrackSchema = z.object({
  id: z.string(), title: z.string(), artist: z.string(), file: z.string(), duration: z.number().positive(),
  rhythm: RhythmSchema.optional(), musicalDuration: z.number().positive().optional(), bpm: z.number().min(30).max(240),
  firstBeatOffset: z.number(), beats: z.array(z.number()), sections: z.array(z.object({
    time: z.number(), label: z.string(), energy: z.number(),
  })), moods: z.array(z.string()), energy: z.number(), license: z.string(), licenseUrl: z.string(),
  genres: z.array(z.string().max(60)).max(12).optional(), types: z.array(z.string().max(60)).max(12).optional(),
  vocalStatus: z.enum(['unknown', 'instrumental', 'singing', 'vocal textures']).optional(),
  description: z.string().max(400).optional(), metadataSource: z.string().max(400).optional(),
  sourceUrl: z.string().url().optional(), sourceTitle: z.string().max(200).optional(),
  uploaded: z.boolean().optional(), waveform: z.array(z.number()).optional(), confidence: z.number().optional(),
});
export type Track = z.infer<typeof TrackSchema>;
export const UsageSchema = z.object({
  id: z.string(), at: z.string(), purpose: z.string(), model: z.string(),
  input: z.number(), output: z.number(), cost: z.number(), estimated: z.boolean().optional(),
});
export type Usage = z.infer<typeof UsageSchema>;
export const ChatSchema = z.object({ id: z.string(), role: z.enum(['user', 'assistant']), text: z.string().max(20000) });
export type Chat = z.infer<typeof ChatSchema>;
export const SnapshotSchema = z.object({
  label: z.string(), settings: SettingsSchema, shots: z.array(ShotSchema), story: StorySchema.nullable(),
  musicId: z.string().nullable(), musicOffset: z.number(), musicChosenByUser: z.boolean().default(false),
  rules: z.array(z.object({ id: z.string(), included: z.boolean(), mustUse: z.boolean() })),
  musicReason: z.string().max(1000).default(''),
  removedAssets: z.array(z.object({ asset: AssetSchema, index: z.number().int().min(0) })).max(500).optional(),
  addedAssetIds: z.array(z.string()).max(500).optional(),
});
export const ProjectSchema = z.object({
  version: z.literal(1), id: z.string(), name: z.string().max(160), revision: z.number().int().min(0),
  created: z.string(), updated: z.string(), brief: z.string().max(6000), settings: SettingsSchema,
  assets: z.array(AssetSchema).max(500), shots: z.array(ShotSchema).max(500), story: StorySchema.nullable(),
  musicId: z.string().nullable(), musicOffset: z.number().min(0), musicChosenByUser: z.boolean().default(false), customTracks: z.array(TrackSchema).max(30),
  usage: z.array(UsageSchema).max(10000), chat: z.array(ChatSchema).max(500),
  history: z.array(SnapshotSchema).max(30),
  musicReason: z.string().max(1000).default(''),
});
export type Project = z.infer<typeof ProjectSchema>;
export const EXAMPLE_BRIEF = 'A warm, adventurous film about our trip. Show the places we explored, the people we shared it with, and the little moments worth remembering.';
export function newProject(): Project {
  const now = new Date().toISOString();
  return { version: VERSION, id: uid(), name: 'My next adventure', revision: 0, created: now, updated: now,
    brief: EXAMPLE_BRIEF, settings: { ...defaults }, assets: [], shots: [], story: null,
    musicId: 'travel-around', musicOffset: 0, musicChosenByUser: false, musicReason: '', customTracks: [], usage: [], chat: [], history: [] };
}
export const totalDuration = (shots: Shot[]) => shots.reduce((n, s) => Math.max(n, s.timelineStart + s.duration), 0);
export const spent = (project: Project) => project.usage.reduce((n, u) => n + u.cost, 0);
export function dimensions(settings: Settings) {
  const even = (n: number) => Math.round(n / 2) * 2;
  const short = even(settings.resolution);
  return settings.aspect === 'landscape' ? { width: even(short * 16 / 9), height: short }
    : settings.aspect === 'portrait' ? { width: short, height: even(short * 16 / 9) }
      : { width: short, height: short };
}
export const formatTime = (n: number) => Math.floor(n / 60) + ':' + Math.floor(n % 60).toString().padStart(2, '0');
export const money = (n: number) => '$' + n.toFixed(n < 0.01 && n > 0 ? 4 : 2);
export const assetTime = (asset: Asset) => asset.captureDate ? new Date(asset.captureDate).getTime() : asset.lastModified;
type AssetHistory = Pick<z.infer<typeof SnapshotSchema>, 'removedAssets' | 'addedAssetIds'>;
export function captureSnapshot(project: Project, label: string, assetHistory: AssetHistory = {}): z.infer<typeof SnapshotSchema> {
  return { label, settings: project.settings, shots: project.shots, story: project.story,
    musicId: project.musicId, musicOffset: project.musicOffset, musicChosenByUser: project.musicChosenByUser,
    rules: project.assets.map(a => ({ id: a.id, included: a.included, mustUse: a.mustUse })), musicReason: project.musicReason, ...assetHistory };
}
export function revise(project: Project, patch: Partial<Project>, label: string, assetHistory: AssetHistory = {}): Project {
  const snapshot = captureSnapshot(project, label, assetHistory);
  return { ...project, ...patch, revision: project.revision + 1, updated: new Date().toISOString(),
    history: [...project.history, snapshot].slice(-30) };
}
export function undo(project: Project): Project {
  const s = project.history.at(-1);
  if (!s) return project;
  const rules = new Map(s.rules.map(r => [r.id, r]));
  const added = new Set(s.addedAssetIds ?? []);
  const assets = project.assets.filter(a => !added.has(a.id));
  for (const removed of [...(s.removedAssets ?? [])].sort((a, b) => a.index - b.index)) {
    if (!assets.some(a => a.id === removed.asset.id)) assets.splice(Math.min(removed.index, assets.length), 0, removed.asset);
  }
  if (assets.length > 500) throw new Error('Undo would exceed the 500-item import limit. Download a project backup before changing the collection.');
  return { ...project, settings: s.settings, shots: s.shots, story: s.story, musicId: s.musicId,
    musicOffset: s.musicOffset, musicChosenByUser: s.musicChosenByUser, assets: assets.map(a => ({ ...a, ...rules.get(a.id) })),
    musicReason: s.musicReason,
    history: project.history.slice(0, -1), revision: project.revision + 1, updated: new Date().toISOString() };
}
