import { musicMarkers } from './rhythm';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Clapperboard, FolderPlus, ScanEye, BookOpen, Music2, SlidersHorizontal, Download, Sparkles, ShieldCheck,
  KeyRound, Check, Upload, Image as ImageIcon, Film, X, Undo2, Save, MessageCircle, Plus, Lock, CheckCircle2,
  HardDrive, Settings2, LoaderCircle, Play, Pause, RefreshCw, AlertCircle, ChevronRight, FolderOpen, Trash2 } from 'lucide-react';
import { EXAMPLE_BRIEF, TrackSchema, assetTime, captureSnapshot, defaults, dimensions, formatTime, money,
  newProject, revise, spent, stages, totalDuration, uid, undo, type Asset, type Project, type Settings, type Shot, type Stage, type Track } from './domain';
import { analysisCache, technicalCache, clearLocalData, downloadBlob, exportProject, loadProject, readProject, saveProject, storageInfo } from './storage';
import { assessAsset, fingerprint, inspectFile, isMedia, sampleAsset, checkAbort, clearMediaCaches } from './media';
import { analyzeAsset, analysisKey, analysisCacheKeys, applyEdit, chatEdit, chooseAlternative, findCrop, estimateAnalysis, OpenAIClient, planStory } from './openai';
import { chronological, localStory, makeTimeline, musicReason, recommendTracks, reflow, validateTimeline } from './timeline';
import { clearAudioCaches, inspectMusic, setBeatGrid } from './audio';
import { exportVideo } from './render';
import { Preview } from './Preview';
import { MusicPreview } from './MusicPreview';
import { applyProjectSettings, removeAsset, retimeExistingEdit, selectSoundtrack } from './project';
import { qualityCandidates, qualityDecision } from './quality';
import { needsSmartCrop, refreshSmartFraming, suggestFraming } from './framing';
import { deviceLimits, Semaphore } from './performance';
import { matchesMusic, mergeTracks, musicTagOptions } from './music';
import { alternativeCandidates, replaceShot } from './alternatives';
import { AssetDialog, Field, Modal, SettingsDialog, ShotInspector } from './Controls';

const stageInfo = {
  import: { label: 'Import', sub: 'Gather your memories', icon: FolderPlus },
  analysis: { label: 'Analysis', sub: 'Find the good moments', icon: ScanEye },
  story: { label: 'Story', sub: 'Give it a little meaning', icon: BookOpen },
  music: { label: 'Music', sub: 'Find your rhythm', icon: Music2 },
  edit: { label: 'Edit', sub: 'Make it feel like you', icon: SlidersHorizontal },
  export: { label: 'Your film', sub: 'Keep it. Share it.', icon: Download },
};
type Job = { label: string; fraction: number };
export default function App() {
  const [project, setProject] = useState<Project>(newProject), current = useRef(project);
  const [loaded, setLoaded] = useState(false), [catalog, setCatalog] = useState<Track[]>([]);
  const [stage, setStage] = useState<Stage>('import'), [files, setFiles] = useState(new Map<string, File>());
  const fileRef = useRef(files);
  const [key, setKey] = useState(''), [keyDialog, setKeyDialog] = useState(false), [settingsDialog, setSettingsDialog] = useState(false);
  const [models, setModels] = useState<string[]>([]), [keyStatus, setKeyStatus] = useState('');
  const [refreshDialog, setRefreshDialog] = useState(false), [forceAnalysis, setForceAnalysis] = useState(false);
  const [settingsRefresh, setSettingsRefresh] = useState(false);
  const [job, setJob] = useState<Job | null>(null), controller = useRef<AbortController | null>(null);
  const [notice, setNotice] = useState(''), [saveStatus, setSaveStatus] = useState('Saved on this device');
  const musicSuggestions = useRef(new Set<string>());
  const [musicQuery, setMusicQuery] = useState(''), [musicGenre, setMusicGenre] = useState(''), [musicMood, setMusicMood] = useState(''), [musicType, setMusicType] = useState('');
  const [filter, setFilter] = useState('all'), [selectedAsset, setSelectedAsset] = useState<string | null>(null);
  const [selectedShot, setSelectedShot] = useState<string | null>(null), [seek, setSeek] = useState({ time: 0, serial: 0 });
  const [message, setMessage] = useState(''), [output, setOutput] = useState<{ url: string; blob: Blob } | null>(null);
  const [directFile, setDirectFile] = useState(false), [dragging, setDragging] = useState(false), [storage, setStorage] = useState('');
  const mediaInput = useRef<HTMLInputElement>(null), folderInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null), musicInput = useRef<HTMLInputElement>(null), chatBottom = useRef<HTMLDivElement>(null);
  const tracks = mergeTracks(catalog, project.customTracks);
  const visibleTracks = recommendTracks(tracks, project.story?.mood || 'uplifting', { style: project.settings.editStyle, duration: project.settings.duration, brief: project.brief })
    .filter(t => matchesMusic(t, { query: musicQuery, genre: musicGenre, mood: musicMood, type: musicType }));
  const track = tracks.find(t => t.id === project.musicId);
  const ready = project.assets.filter(a => a.status === 'ready' && a.included);
  const linked = ready.filter(a => files.has(a.id)).length, analyzed = ready.filter(a => !!a.analysis).length;
  const duration = totalDuration(project.shots), size = dimensions(project.settings);
  const commit = (next: Project) => { current.current = next; setProject(next); };
  const mutate = (fn: (p: Project) => Project) => commit(fn(current.current));
  const syncFiles = (next: Map<string, File>) => { fileRef.current = next; setFiles(next); };
  const allTracks = () => mergeTracks(catalog, current.current.customTracks);
  const client = () => new OpenAIClient(key, current.current.settings, () => spent(current.current),
    usage => mutate(p => ({ ...p, usage: [...p.usage, usage] })));
  const notify = (text: string) => setNotice(text);
  const invalidateOutput = () => setOutput(old => { if (old) URL.revokeObjectURL(old.url); return null; });

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadProject().catch(() => null), fetch(import.meta.env.BASE_URL + 'music/catalog.json').then(r => r.json())])
      .then(([saved, data]) => {
        if (cancelled) return;
        if (saved) commit(refreshSmartFraming(saved));
        setCatalog(data.map((t: unknown) => TrackSchema.parse(t))); setLoaded(true);
      }).catch(() => { setLoaded(true); notify('The bundled music library could not be loaded. You can still upload your own music.'); });
    void storageInfo().then(info => setStorage('usage' in info && info.usage ? (info.usage / 1024 / 1024).toFixed(1) + ' MB stored locally' : 'Private, local workspace'));
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    setSaveStatus('Saving…');
    const timer = setTimeout(() => void saveProject(project).then(() => setSaveStatus('Saved on this device'))
      .catch(() => { setSaveStatus('Download a project backup'); notify('Local storage is full or unavailable. Download your project to keep your edit.'); }), 700);
    return () => clearTimeout(timer);
  }, [project, loaded]);
  useEffect(() => { chatBottom.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [project.chat.length]);
  useEffect(() => () => { controller.current?.abort(); }, []);

  async function run(task: (signal: AbortSignal) => Promise<void>, label: string) {
    if (controller.current) return;
    const abort = new AbortController(); controller.current = abort; setJob({ label, fraction: 0 }); setNotice('');
    try { await task(abort.signal); }
    catch (error) {
      notify(abort.signal.aborted ? 'Cancelled. Completed work has been kept; an interrupted export needs to restart.'
        : error instanceof Error ? error.message : 'Something went wrong. Your project has been kept.');
    } finally { controller.current = null; setJob(null); }
  }
  async function importFiles(incoming: File[], signal: AbortSignal) {
    const accepted = incoming.filter(isMedia);
    if (!accepted.length) throw new Error('Choose photos or videos. Upload music in the Music step.');
    let skipped = 0, duplicates = 0, failed = 0;
    const before = current.current, addedAssetIds: string[] = [];
    const nextFiles = new Map(fileRef.current);
    try {
    for (let i = 0; i < accepted.length; i++) {
      checkAbort(signal);
      const file = accepted[i], id = await fingerprint(file), existing = current.current.assets.find(a => a.id === id);
      if (existing) { nextFiles.set(id, file); duplicates++; }
      else if (current.current.assets.length >= 500) skipped++;
      else {
        const asset = await inspectFile(file, signal);
        if (asset.status !== 'ready') failed++;
        nextFiles.set(asset.id, file);
        mutate(p => ({ ...p, assets: [...p.assets, asset], revision: p.revision + 1 }));
        addedAssetIds.push(asset.id);
      }
      if (i % 8 === 0 || i === accepted.length - 1) {
        syncFiles(new Map(nextFiles));
        setJob({ label: 'Reading your media · ' + (i + 1) + ' of ' + accepted.length, fraction: (i + 1) / accepted.length });
        await new Promise(r => setTimeout(r, 0));
      }
    }
    } finally {
      syncFiles(nextFiles);
      if (addedAssetIds.length) {
        mutate(p => ({ ...p, history: [...p.history, captureSnapshot(before, 'Import media', { addedAssetIds })].slice(-30),
          revision: p.revision + 1, updated: new Date().toISOString() }));
        invalidateOutput();
      }
    }
    const summary = [skipped ? skipped + ' files were left out because this project has a 500-item limit.' : '',
      failed ? failed + ' files need conversion; check their media cards.' : '',
      duplicates ? duplicates + ' existing files were relinked or deduplicated.' : ''].filter(Boolean).join(' ');
    if (summary) notify(summary);
  }
  const onMedia = (items: File[]) => void run(signal => importFiles(items, signal), 'Reading your media');
  async function demo() {
    await run(async signal => {
      if (current.current.assets.length) commit(newProject());
      syncFiles(new Map());
      const list = await Promise.all(['desert.svg', 'mountains.svg', 'sunset.svg', 'coast.mp4'].map(async (name, i) => {
        const r = await fetch(import.meta.env.BASE_URL + 'demo/' + name, { signal });
        if (!r.ok) throw new Error('The sample trip could not be loaded.');
        return new File([await r.blob()], name, { type: name.endsWith('mp4') ? 'video/mp4' : 'image/svg+xml', lastModified: Date.UTC(2026, 7, i + 1, 12) });
      }));
      commit({ ...current.current, name: 'A little further', brief: 'A warm, unhurried trip through open landscapes.', settings: { ...defaults, duration: 20, resolution: 720 } });
      await importFiles(list, signal);
      await createLocalDraft(signal);
      notify('Sample trip ready. This is a local draft; AI analysis is available when you connect a key.');
    }, 'Opening a sample trip');
  }
  async function ensureTechnical(asset: Asset, signal: AbortSignal, depth = current.current.settings.analysisDepth) {
    checkAbort(signal);
    if (asset.technical && (depth === 'quick' || asset.technical.profile !== 'quick')) return;
    const file = fileRef.current.get(asset.id);
    const cached = await technicalCache(asset.id) ?? (depth === 'quick' ? await technicalCache(asset.id, undefined, 'quick') : undefined);
    const technical = cached ?? (file ? await assessAsset(asset, file, signal, depth) : undefined);
    if (technical) {
      if (!cached) await technicalCache(asset.id, technical, depth);
      mutate(p => ({ ...p, assets: p.assets.map(a => a.id === asset.id ? { ...a, technical } : a) }));
    }
  }
  async function assessQualityAll(signal: AbortSignal) {
    const candidates = current.current.assets.filter(a => a.included && a.status === 'ready');
    const queue = new Semaphore(deviceLimits().decoders); let complete = 0;
    await Promise.all(candidates.map(asset => queue.run(async () => {
      await ensureTechnical(asset, signal);
      setJob({ label: 'Checking capture quality locally · ' + (++complete) + ' of ' + candidates.length, fraction: complete / candidates.length });
    }, signal)));
  }
  const musicPreferences = (p: Project) => ({ style: p.settings.editStyle, duration: p.settings.duration, brief: p.brief });
  function selectAutomaticMusic(p: Project, story: NonNullable<Project['story']>) {
    return selectSoundtrack(p, story, allTracks());
  }
  async function createLocalDraft(signal: AbortSignal) {
    await assessQualityAll(signal);
    const p = current.current, story = localStory(p);
    const { chosen, ...music } = selectAutomaticMusic(p, story), draft = { ...p, story, ...music };
    const result = makeTimeline(draft, story.shots, chosen);
    commit(revise(p, { story, ...music, shots: result.shots }, 'Local draft'));
    setStage('edit'); invalidateOutput(); if (result.notices.length) notify(result.notices.join(' '));
  }
  const buildLocal = () => { void run(createLocalDraft, 'Making a local draft'); };
  async function refineAsset(asset: Asset, api: OpenAIClient, signal: AbortSignal) {
    const file = fileRef.current.get(asset.id); if (!file) throw new Error('Relink this source file first.');
    await ensureTechnical(asset, signal, 'thorough');
    asset = current.current.assets.find(a => a.id === asset.id)!;
    const candidates = qualityCandidates(asset, current.current.settings);
    const w = candidates.sort((a, b) => b.score - a.score)[0];
    if (!w) throw new Error('No eligible moment at these quality settings. Mark the source must-use or choose Include more to inspect it.');
    const h = asset.analysis?.highlights.filter(h => h.start >= w.start && h.end <= w.end).sort((a, b) => b.score - a.score)[0];
    const start = h ? Math.max(w.start, h.start - .5) : w.start, end = h ? Math.min(w.end, h.end + .5) : w.end;
    const times = Array.from({ length: 5 }, (_, i) => Math.min(asset.duration - 0.001, start + (i + 0.5) * (end - start) / 5));
    const samples = await sampleAsset(asset, file, 5, signal, times);
    const analysis = await analyzeAsset(api, asset, samples, current.current.settings, signal, asset.analysis);
    await analysisCache(analysis.key, analysis);
    mutate(p => ({ ...p, assets: p.assets.map(a => a.id === asset.id ? { ...a, analysis } : a) }));
  }
  async function analyzeAll(signal: AbortSignal, force = false) {
    if (!key) { setKeyDialog(true); throw new Error('Connect your OpenAI key to analyze media.'); }
    const candidates = current.current.assets.filter(a => a.included && a.status === 'ready');
    if (!candidates.length) throw new Error('Import some media first.');
    setStage('analysis');
    const controller = new AbortController(), taskSignal = AbortSignal.any([signal, controller.signal]);
    const depth = current.current.settings.analysisDepth;
    const qualityQueue = new Semaphore(deviceLimits().decoders);
    // Start local inspection independently so network waits never hold the decode queue.
    let inspected = 0, index = 0, complete = 0, failure: unknown = null;
    let progressTimer: ReturnType<typeof setTimeout> | null = null;
    const publishProgress = () => {
      progressTimer = null;
      setJob({ label: 'Capture checks ' + inspected + '/' + candidates.length + ' · Understood ' + complete + '/' + candidates.length,
        fraction: (inspected * .3 + complete * .7) / candidates.length });
    };
    // A cached rewrite can finish hundreds of items in the same microtask burst.
    // Publish progress on a task boundary, rather than nesting React updates per item.
    const progress = () => { if (!progressTimer) progressTimer = setTimeout(publishProgress, 80); };
    const inspections = candidates.map(a => qualityQueue.run(async () => {
      await ensureTechnical(a, taskSignal, depth); inspected++; progress();
    }, taskSignal).then(() => null, error => error));
    const api = client();
    const worker = async () => {
      while (index < candidates.length && !failure) {
        const candidateIndex = index++, candidate = candidates[candidateIndex];
        try {
          const inspectionError = await inspections[candidateIndex];
          if (inspectionError) throw inspectionError;
          checkAbort(taskSignal);
          const asset = current.current.assets.find(a => a.id === candidate.id)!;
          if (!qualityCandidates(asset, current.current.settings).length) { complete++; progress(); continue; }
          const cacheKey = analysisKey(asset, current.current.settings);
          const keys = analysisCacheKeys(asset, current.current.settings);
          let cached = force ? undefined : keys.includes(asset.analysis?.key ?? '') ? asset.analysis : undefined;
          if (!force && !cached) for (const key of keys) { cached = await analysisCache(key); if (cached) break; }
          if (cached) {
            if (cached !== asset.analysis) mutate(p => ({ ...p, assets: p.assets.map(a => a.id === asset.id ? { ...a, analysis: cached } : a) }));
          }
          else {
            const file = fileRef.current.get(asset.id);
            if (!file) throw new Error('Relink your source files before analyzing.');
            const samples = await sampleAsset(asset, file, current.current.settings.analysisDepth === 'quick' ? Math.min(3, current.current.settings.samples) : current.current.settings.samples, taskSignal, undefined, current.current.settings);
            const analysis = await analyzeAsset(api, asset, samples, current.current.settings, taskSignal);
            await analysisCache(cacheKey, analysis);
            mutate(p => ({ ...p, assets: p.assets.map(a => a.id === asset.id ? { ...a, analysis } : a) }));
          }
          complete++;
          progress();
        } catch (error) { if (!failure) failure = error; controller.abort(); }
      }
    };
    try {
      await Promise.all(Array.from({ length: current.current.settings.analysisConcurrency || deviceLimits().requests }, () => worker()));
      await Promise.all(inspections);
      if (failure) throw failure;
    } finally {
      if (progressTimer) clearTimeout(progressTimer);
      // Flush once and leave no delayed update that could resurrect a finished job.
      if (!taskSignal.aborted) publishProgress();
    }
  }
  async function makeAIStory(signal: AbortSignal, force = false) {
    await analyzeAll(signal, force);
    const api = client();
    const refine = current.current.assets.filter(a => a.included && a.kind === 'video' && a.duration > 12 && a.analysis && !a.analysis.refined && current.current.settings.analysisDepth === 'thorough').sort((a, b) => Number(b.mustUse) - Number(a.mustUse) || (b.analysis!.quality - a.analysis!.quality)).slice(0, 2);
    for (const asset of refine) {
      setJob({ label: 'Taking a closer look at a promising moment', fraction: 0.5 });
      await refineAsset(asset, api, signal);
    }
    setStage('story'); setJob({ label: 'Finding the story in your trip', fraction: 0.25 });
    const recoveryNotes: string[] = [];
    const p = current.current, story = await planStory(api, p, signal, allTracks(), notice => recoveryNotes.push(notice));
    const { chosen, ...music } = selectAutomaticMusic(p, story);
    const draft = { ...current.current, story, ...music };
    const result = makeTimeline(draft, story.shots, chosen);
    result.notices.unshift(...recoveryNotes);
    for (let i = 0; i < result.shots.length; i++) {
      const s = result.shots[i], a = draft.assets.find(a => a.id === s.assetId)!;
      const evidence = s.framing ?? a.analysis?.framing;
      if (!needsSmartCrop(a, draft.settings) || s.locked || s.framingMode !== 'auto' || (evidence?.focusX != null && evidence?.focusY != null)) continue;
      setJob({ label: 'Composing a crop for a selected moment', fraction: (i + 1) / result.shots.length });
      try { result.shots[i] = await analyzeShotCrop(draft, s, api, signal); }
      catch (error) {
        if (signal.aborted) throw error;
        result.notices.push('Some crops use the available framing evidence. ' + (error as Error).message + ' You can refine an individual crop in Edit.');
        break;
      }
    }
    commit(revise(current.current, { story, ...music, shots: result.shots }, 'AI story'));
    invalidateOutput(); if (result.notices.length) notify(result.notices.join(' '));
  }
  async function renderFilm(signal: AbortSignal, destination?: FileSystemFileHandle) {
    setStage('export'); invalidateOutput();
    const p = current.current;
    const errors = validateTimeline(p.shots, p.assets, p.settings.chronological);
    if (errors.length) throw new Error(errors.join(' '));
    const result = await exportVideo(p, fileRef.current, allTracks().find(t => t.id === p.musicId),
      (fraction, label) => setJob({ fraction, label }), signal, destination);
    if (current.current.revision !== p.revision) throw new Error('The project changed during export. Render the current edit again.');
    setOutput({ url: URL.createObjectURL(result), blob: result });
  }
  async function automatic(force = false) {
    if (!key) { setKeyDialog(true); return; }
    await run(async signal => { await makeAIStory(signal, force); setStage('edit'); }, 'Preparing your edit');
  }
  async function startExport() {
    let destination: FileSystemFileHandle | undefined;
    if (directFile && 'showSaveFilePicker' in window) {
      try {
        destination = await (window as unknown as { showSaveFilePicker: (o: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker({
          suggestedName: current.current.name + '.mp4', types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }],
        });
      } catch { return; }
    }
    await run(signal => renderFilm(signal, destination), 'Preparing your film');
  }
  function saveAsset(asset: Asset) {
    try {
      const p = current.current;
      if (!asset.included && p.shots.some(s => s.assetId === asset.id && s.locked)) throw new Error('Unlock the shot using this media before excluding it.');
      const assets = p.assets.map(a => a.id === asset.id ? asset : a);
      let shots = reflow(p.shots.filter(s => s.assetId !== asset.id || asset.included));
      if (p.settings.chronological) shots = reflow([...shots].sort((a, b) => assetTime(assets.find(x => x.id === a.assetId)!) - assetTime(assets.find(x => x.id === b.assetId)!) || a.sourceIn - b.sourceIn));
      commit(revise(p, { assets, shots }, 'Media preferences')); invalidateOutput();
    } catch (error) { notify((error as Error).message); }
  }
  function removeMediaAsset(id: string) {
    if (controller.current) return;
    const p = current.current, asset = p.assets.find(a => a.id === id);
    if (!asset) return;
    const uses = p.shots.filter(s => s.assetId === id).length;
    commit(removeAsset(p, id));
    // Retain the lazy File handle for Undo; source files and cached analyses are untouched.
    if (selectedAsset === id) setSelectedAsset(null);
    if (p.shots.some(s => s.id === selectedShot && s.assetId === id)) setSelectedShot(null);
    invalidateOutput();
    notify('Removed ' + asset.name + ' from this project' + (uses ? ' and ' + uses + ' timeline shot' + (uses > 1 ? 's' : '') : '')
      + '. Your original file is unchanged. Use Undo to restore it.'
      + (p.story !== current.current.story ? ' Refresh the film to rebuild its story.' : ''));
  }
  function saveShot(shot: Shot) {
    const p = current.current, asset = p.assets.find(a => a.id === shot.assetId)!;
    const duration = Math.round((asset.kind === 'video' ? shot.sourceOut - shot.sourceIn : shot.duration) * p.settings.fps) / p.settings.fps;
    const updated = { ...shot, duration, sourceOut: shot.sourceIn + duration };
    const shots = reflow(p.shots.map(s => s.id === shot.id ? updated : s));
    const errors = validateTimeline(shots, p.assets, p.settings.chronological);
    if (errors.length) return notify(errors.join(' '));
    commit(revise(p, { shots }, 'Manual shot edit')); invalidateOutput();
  }
  function chooseMusic(id: string | null, offset = current.current.musicOffset, automatic = false) {
    try {
      const p = current.current, chosen = allTracks().find(t => t.id === id);
      const reason = automatic && chosen ? musicReason(chosen, p.story?.mood ?? 'uplifting', p.settings)
        : id ? 'Your selected soundtrack.' : 'Your choice: original sound only.';
      const draft = { ...p, musicId: id, musicOffset: offset, musicChosenByUser: !automatic, musicReason: reason };
      const result = retimeExistingEdit(draft, chosen);
      commit(revise(p, { musicId: id, musicOffset: offset, musicChosenByUser: !automatic, musicReason: reason, shots: result.shots }, 'Music and timing')); invalidateOutput();
      if (result.notices.length) notify(result.notices.join(' '));
    } catch (error) { notify((error as Error).message); }
  }
  function chooseNextMusic() {
    const p = current.current;
    if (p.musicId) musicSuggestions.current.add(p.musicId);
    const ranked = recommendTracks(allTracks(), p.story?.mood || 'uplifting', musicPreferences(p));
    const chosen = ranked.find(t => t.id !== p.musicId && !musicSuggestions.current.has(t.id))
      ?? ranked.find(t => t.id !== p.musicId);
    if (!chosen) return;
    if (musicSuggestions.current.has(chosen.id)) musicSuggestions.current.clear();
    musicSuggestions.current.add(chosen.id); chooseMusic(chosen.id, 0, true);
  }
  async function analyzeShotCrop(p: Project, shot: Shot, api: OpenAIClient, signal: AbortSignal): Promise<Shot> {
    const asset = p.assets.find(a => a.id === shot.assetId)!, file = fileRef.current.get(asset.id);
    if (!needsSmartCrop(asset, p.settings)) return { ...shot, ...suggestFraming(asset, { ...p.settings, fit: 'auto' }) };
    if (!file) throw new Error('Relink this source file before refining its crop.');
    const times = asset.kind === 'video' ? [.15, .5, .85].map(t => Math.min(asset.duration - .001, shot.sourceIn + shot.duration * t)) : undefined;
    const samples = await sampleAsset(asset, file, 3, signal, times);
    const framing = await findCrop(api, asset, shot, p.settings, samples, signal, p.brief);
    return { ...shot, framing, ...suggestFraming(asset, { ...p.settings, fit: 'auto' }, framing) };
  }
  function refineCrop(shotId: string) {
    if (!key) { setKeyDialog(true); return; }
    void run(async signal => {
      const p = current.current, shot = p.shots.find(s => s.id === shotId);
      if (!shot || shot.locked) throw new Error('Unlock a selected shot before refining its crop.');
      const updated = await analyzeShotCrop(p, shot, client(), signal);
      if (current.current.revision !== p.revision) throw new Error('The edit changed while the crop was being chosen. Try again.');
      commit(revise(current.current, { shots: p.shots.map(s => s.id === shotId ? updated : s) }, 'Refine shot crop'));
      invalidateOutput(); setSelectedShot(shotId); setStage('edit'); setSeek(s => ({ time: shot.timelineStart, serial: s.serial + 1 }));
    }, 'Finding a better crop');
  }
  function autoAlternative(shotId: string) {
    void run(async signal => {
      await assessQualityAll(signal);
      const p = current.current, linked = new Set(fileRef.current.keys());
      const candidates = alternativeCandidates(p, shotId, linked);
      if (!candidates.length) throw new Error('No alternative fits this shot’s duration, chronology and must-use rules. Add more footage or adjust those constraints.');
      const choice = key ? await chooseAlternative(client(), p, shotId, candidates, signal)
        : { candidateId: candidates[0].id, reason: 'A different readable moment selected from local quality and scene information.', caption: candidates[0].caption };
      if (!choice.candidateId) throw new Error(choice.reason || 'No suitable alternative was found for this moment.');
      if (current.current.revision !== p.revision) throw new Error('The edit changed while an alternative was being chosen. Try again.');
      let next = replaceShot(current.current, shotId, choice.candidateId, choice.reason, choice.caption, linked);
      const replacement = next.shots.find(s => s.id === shotId)!, asset = next.assets.find(a => a.id === replacement.assetId)!;
      let cropNotice = '';
      if (key && needsSmartCrop(asset, next.settings) && replacement.framingMode === 'auto' && (asset.analysis?.framing?.focusX == null || asset.analysis.framing.focusY == null)) {
        try { const updated = await analyzeShotCrop(next, replacement, client(), signal); next = { ...next, shots: next.shots.map(s => s.id === shotId ? updated : s) }; }
        catch (error) { if (signal.aborted) throw error; cropNotice = ' Crop refinement: ' + (error as Error).message; }
      }
      if (current.current.revision !== p.revision) throw new Error('The edit changed while an alternative was being chosen. Try again.');
      commit({ ...next, usage: current.current.usage }); invalidateOutput(); setSelectedShot(shotId); setStage('edit');
      setSeek(s => ({ time: next.shots.find(s => s.id === shotId)!.timelineStart, serial: s.serial + 1 }));
      notify('Replaced this shot. ' + choice.reason + ' Use Undo to restore the previous moment.' + cropNotice);
    }, 'Choosing an alternative moment');
  }
  function saveSettings(settings: Settings) {
    try {
      const result = applyProjectSettings(current.current, settings, track, settingsRefresh);
      commit(result.project); setSettingsDialog(false); invalidateOutput();
      if (settingsRefresh) { setStage('edit'); notify(['Settings applied to the existing edit. Render your film to download the updated version.', ...result.notices].join(' ')); }
      else if (result.notices.length) notify(result.notices.join(' '));
      setSettingsRefresh(false);
    } catch (error) { notify(error instanceof Error ? error.message : 'Check your settings.'); }
  }
  async function sendChat(text = message) {
    if (!text.trim()) return;
    if (!key) { setKeyDialog(true); return; }
    if (!project.assets.length) return notify('Import media before asking the editor for changes.');
    setMessage('');
    mutate(p => ({ ...p, chat: [...p.chat, { id: uid(), role: 'user' as const, text: text.trim() }].slice(-500) }));
    await run(async signal => {
      const p = current.current, revision = p.revision;
      const edit = await chatEdit(client(), p, text, allTracks(), signal);
      const recoveryNotes: string[] = [];
      const next = applyEdit(current.current, revision, edit, allTracks(), notice => recoveryNotes.push(notice));
      commit({ ...next, chat: [...next.chat, { id: uid(), role: 'assistant' as const, text: [edit.message, ...recoveryNotes].join(' ') }].slice(-500) });
      if (recoveryNotes.length) notify(recoveryNotes.join(' '));
      if (edit.operations.length || edit.story) { invalidateOutput(); if (next.shots.length) setStage('edit'); }
    }, 'Your editor is thinking');
  }
  const asset = project.assets.find(a => a.id === selectedAsset);
  const shot = project.shots.find(s => s.id === selectedShot);
  const orderedAssets = chronological(project.assets).filter(a => filter === 'all' || a.kind === filter);
  const activeIndex = stages.indexOf(stage);
  const creativeBrief = <div className={'project-brief' + (project.assets.length ? ' loaded' : '')}>
    <div><span className="eyebrow">THE FEEL OF YOUR FILM</span><h3>What should we remember?</h3></div>
    <textarea aria-label="Creative brief" rows={2} placeholder="Describe the mood, people, places and moments you want to remember…"
      value={project.brief} disabled={!!job} onChange={e => mutate(p => ({ ...p, brief: e.target.value }))}/>
    {!project.brief && <button className="text-button" disabled={!!job} onClick={() => mutate(p => ({ ...p, brief: EXAMPLE_BRIEF }))}>Use an editable example</button>}
  </div>;

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="./" onClick={e => e.preventDefault()}><span className="brand-mark"><Clapperboard size={25}/></span><span>VideoBot<span className="brand-dot">.</span></span></a>
      <div className="sidebar-caption">A little footage.<br/>A story worth keeping.</div>
      <nav aria-label="Creation steps">{stages.map((s, i) => {
        const Icon = stageInfo[s].icon;
        const complete = s === 'import' ? ready.length > 0 : s === 'analysis' ? analyzed > 0 : s === 'story' ? !!project.story
          : s === 'music' ? !!track : s === 'edit' ? project.shots.length > 0 : !!output;
        return <button key={s} aria-current={s === stage ? 'step' : undefined} className={'step ' + (s === stage ? 'active' : '')}
          onClick={() => setStage(s)}><Icon size={19}/><span><strong>{stageInfo[s].label}</strong><small>{stageInfo[s].sub}</small></span>
          {complete && s !== stage && <Check size={14} className="step-check"/>}</button>;
      })}</nav>
    </aside>
    <div className="main-shell">
      <header className="topbar">
        <div className="project-title"><span className="eyebrow">YOUR PROJECT</span>
          <input aria-label="Project name" value={project.name} maxLength={160} disabled={!!job}
            onChange={e => mutate(p => ({ ...p, name: e.target.value, revision: p.revision + 1 }))}/>
          <button className="project-config" disabled={!!job} aria-label="Project settings" title="Project settings" onClick={() => setSettingsDialog(true)}>{formatTime(project.settings.duration)} · {project.settings.resolution}p · {project.settings.aspect}<Settings2 size={11}/></button></div>
        <div className="topbar-actions"><span className="save-status"><CheckCircle2 size={14}/>{saveStatus}</span>
          <button className="icon-button" aria-label="Open project" title="Open project" disabled={!!job} onClick={() => projectInput.current?.click()}><FolderOpen size={18}/></button>
          <button className="icon-button" aria-label="Download project" title="Download project" onClick={() => exportProject(project)}><Save size={18}/></button>
          <button className="icon-button" aria-label="Undo edit" title="Undo edit" disabled={!!job || !project.history.length} onClick={() => {
            try { commit(refreshSmartFraming(undo(current.current))); invalidateOutput(); } catch (error) { notify((error as Error).message); }
          }}><Undo2 size={18}/></button>
          <button className="button secondary small refresh-button" disabled={!!job || !ready.length} onClick={() => setRefreshDialog(true)}><RefreshCw size={14}/>Refresh film</button>
          <button className={'key-button ' + (key ? 'connected' : '')} onClick={() => setKeyDialog(true)} disabled={!!job}><KeyRound size={15}/>{key ? 'AI connected' : 'Connect AI'}</button>
        </div>
      </header>
      <div className="workspace-row"><main className="workspace" aria-busy={!!job}>
        <div className="breadcrumb">YOUR FILM <ChevronRight size={12}/><span>{stageInfo[stage].label}</span><span className="step-count">STEP {activeIndex + 1} OF 6</span></div>
        {notice && <div className="notice" role="status"><AlertCircle size={17}/><span>{notice}</span><button className="icon-button" aria-label="Dismiss notice" onClick={() => setNotice('')}><X size={16}/></button></div>}
        {!!project.assets.length && linked < ready.length && <div className="relink-banner"><FolderOpen size={17}/><span>{ready.length - linked} source files need relinking. Select the original files or folder to reconnect your saved edit.</span><button className="text-button" disabled={!!job} onClick={() => mediaInput.current?.click()}>Relink files</button></div>}
        {job && <div className="job-banner" role="status"><LoaderCircle className="spin" size={18}/><div><strong>{job.label}</strong><div className="progress-track"><span style={{ width: Math.max(2, job.fraction * 100) + '%' }}/></div></div><button className="text-button" onClick={() => controller.current?.abort()}>Cancel</button></div>}
        {stage === 'import' && <>
          <div className="page-heading"><div><span className="eyebrow">THE FIRST STEP TO A GOOD STORY</span><h1>{project.assets.length ? 'Your travel collection.' : <>Big adventures.<br/>Little moments. Your film.</>}</h1>
            <p>Bring your photos and videos. We’ll find the story between them.</p></div>
            {!!project.assets.length && <button className="button primary" disabled={!!job} onClick={() => mediaInput.current?.click()}><Plus size={17}/>Add media</button>}</div>
          {!!project.assets.length && <div className="import-top-actions"><button className="text-button" disabled={!!job || !ready.length} onClick={buildLocal}>Quick local draft</button><button className="button primary" disabled={!!job || !ready.length} onClick={() => void automatic()}><Sparkles size={17}/>Create automatically</button></div>}
          {!project.assets.length ? <div className={'import-hero ' + (dragging ? 'dragging' : '')}
            onDragOver={(e: DragEvent) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); onMedia(Array.from(e.dataTransfer.files)); }}>
            <div className="sample-collage" aria-hidden="true"><div className="collage-card back"><img src={import.meta.env.BASE_URL + 'demo/mountains.svg'} alt=""/><span>Somewhere new.</span></div>
              <div className="collage-card front"><img src={import.meta.env.BASE_URL + 'demo/desert.svg'} alt=""/><span>A moment worth keeping.</span></div><span className="collage-stamp"><Sparkles size={18}/> made into a memory</span></div>
            <div className="import-copy"><div className="upload-symbol"><Upload size={27}/></div><h2>Drop a trip in here.</h2><p>Photos, videos, a whole folder of good times.<br/>Up to 500 items, all kept on your device.</p>
              <div className="action-row centered"><button className="button primary" disabled={!!job} onClick={() => mediaInput.current?.click()}><FolderPlus size={17}/>Choose photos & videos</button>
                <button className="button secondary" disabled={!!job} onClick={() => folderInput.current?.click()}>Choose folder</button></div>
              <button className="sample-link" disabled={!!job || !loaded} onClick={() => void demo()}><Play size={13}/>Try a sample trip</button></div>
          </div> : <>
            <div className="collection-toolbar"><div className="filter-tabs">{['all', 'photo', 'video'].map(f => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? 'All memories' : f === 'photo' ? 'Photos' : 'Videos'}<span>{f === 'all' ? project.assets.length : project.assets.filter(a => a.kind === f).length}</span></button>)}</div>
              <span className="muted small-text">{ready.length} included · {project.settings.chronological ? 'Capture-date order' : 'Creative order'}</span></div>
            {creativeBrief}
            <div className="media-grid">{orderedAssets.map(a => <article className={'media-card ' + (!a.included ? 'excluded' : '')} key={a.id}>
              <button className="media-image" aria-label={'Inspect ' + a.name} onClick={() => setSelectedAsset(a.id)}>
                {a.thumbnail ? <img src={a.thumbnail} alt={a.analysis?.summary || a.name} loading="lazy"/> : <div className="unsupported-image"><AlertCircle size={28}/><span>Needs conversion</span></div>}
                <span className="media-kind">{a.kind === 'video' ? <><Film size={12}/>{formatTime(a.duration)}</> : <ImageIcon size={13}/>}</span>
                {a.mustUse && <span className="must-use"><Sparkles size={12}/>Must use</span>}
              </button>
              <button className={'include-toggle ' + (a.included ? 'included' : '')} aria-label={(a.included ? 'Exclude ' : 'Include ') + a.name} disabled={!!job || a.status !== 'ready'} onClick={() => saveAsset({ ...a, included: !a.included })}>{a.included && <Check size={14}/>}</button>
              <button className="media-remove" aria-label={'Remove ' + a.name + ' from project'} title="Remove from project; keep the original file" disabled={!!job}
                onClick={() => removeMediaAsset(a.id)}><X size={14}/></button>
              <div className="media-meta"><strong title={a.name}>{a.analysis?.tags.slice(0, 2).join(' · ') || a.name}</strong><span>{a.captureDate ? new Date(a.captureDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date unknown'}{a.dateSource === 'file' ? ' · approximate' : ''}</span>
                {a.technical && <span className={'quality-label ' + (!qualityCandidates(a, project.settings).length ? 'concern' : '')}>{qualityCandidates(a, project.settings).length ? 'Capture quality checked' : 'Review capture quality'}</span>}</div>
            </article>)}</div>
          </>}
          <div className="privacy-note"><ShieldCheck size={17}/><span>Originals stay on your device. Selected image samples go to OpenAI when you use AI.</span></div>
          {!project.assets.length && creativeBrief}
        </>}
        {stage === 'analysis' && <>
          <div className="page-heading"><div><span className="eyebrow">LESS SCROLLING. MORE GOOD MOMENTS.</span><h1>See the story taking shape.</h1><p>VideoBot looks for scenes, details, and moments worth keeping.</p></div>
            <button className="button primary" disabled={!!job || !ready.length} onClick={() => void run(analyzeAll, 'Starting media analysis')}><ScanEye size={17}/>{analyzed ? 'Continue analysis' : 'Analyze media'}</button></div>
          <div className="stats-grid"><div><span className="eyebrow">READY TO EXPLORE</span><strong>{ready.length}<small>memories</small></strong></div><div><span className="eyebrow">ALREADY UNDERSTOOD</span><strong>{analyzed}<small>cached analyses</small></strong></div><div><span className="eyebrow">ESTIMATE, INCLUDING STORY</span><strong>{money(estimateAnalysis(project))}<small>before cache savings</small></strong></div></div>
          <p className="muted">Free local checks look for usable capture windows before AI sees selected images. Short adjacent-frame sequences estimate image motion; sparse stills cannot establish shake. Sampling can miss brief events. Mark favorites must-use.</p>
          <button className="text-button" disabled={!!job || !ready.length} onClick={() => void run(assessQualityAll, 'Checking capture quality locally')}>Check quality without AI</button>
          <div className="analysis-list">{ready.map(a => <button className="analysis-card" key={a.id} onClick={() => setSelectedAsset(a.id)}>
            <img src={a.thumbnail} alt=""/><div><div className="section-heading"><h3>{a.analysis?.tags.slice(0, 3).join(' · ') || a.name}</h3><span className={'pill ' + (a.analysis ? 'green' : '')}>{a.analysis ? 'Analyzed' : 'Waiting'}</span></div>
              <p>{a.analysis?.summary || 'Ready for a closer look.'}</p>{a.analysis && <small>{a.analysis.mood} · {a.analysis.highlights.length} suggested moments{a.analysis.refined ? ' · refined' : ''}</small>}
              {a.technical && <small className="quality-label">{qualityCandidates(a, project.settings).length ? qualityCandidates(a, project.settings).length + ' eligible source ranges' : 'Below your quality preference'} · {qualityDecision(a, a.technical.windows[0], project.settings).reasons.join(' · ') || 'No strong capture concern detected'}</small>}</div>
          </button>)}</div>
          {!ready.length && <Empty icon={<ScanEye/>} title="Your moments come first." text="Import photos and videos to discover what belongs in your film." action={() => setStage('import')} label="Import media"/>}
        </>}
        {stage === 'story' && <>
          <div className="page-heading"><div><span className="eyebrow">A TRIP IS MORE THAN A CAMERA ROLL</span><h1>Give your memories a story.</h1><p>A beginning, a little adventure, and an ending that stays with you.</p></div><button className="button primary" disabled={!!job || !ready.length} onClick={() => void run(makeAIStory, 'Writing your story')}><Sparkles size={17}/>{project.story ? 'Rewrite story' : 'Write my story'}</button></div>
          {project.story ? <><article className="story-intro"><span className="eyebrow">{project.story.mood.toUpperCase()} · {project.settings.chronological ? 'CHRONOLOGICAL' : 'CREATIVE'} EDIT</span><h2>{project.story.title}</h2><p>{project.story.summary}</p></article>
            <div className="chapters">{project.story.chapters.map((chapter, i) => <article className="chapter" key={i}><span className="chapter-line"/><div><span className="eyebrow">CHAPTER {i + 1}</span><h3>{chapter.title}</h3><p>{chapter.summary}</p><div className="chapter-images">{chapter.assetIds.slice(0, 6).map(id => { const a = project.assets.find(a => a.id === id); return a && <img src={a.thumbnail} alt={a.analysis?.summary || a.name} key={id}/>; })}</div></div></article>)}</div>
            <div className="action-row"><button className="button secondary" onClick={() => setStage('music')}><Music2 size={16}/>Choose the soundtrack</button><button className="button primary" onClick={() => setStage('edit')}><Play size={16}/>Watch the draft</button></div></>
            : <Empty icon={<BookOpen/>} title="Every good trip has an arc." text="Let AI shape your memories into a visual story, or start with a chronological local draft." action={buildLocal} label="Create a local draft" disabled={!!job || !ready.length}/>}
        </>}
        {stage === 'music' && <>
          <div className="page-heading"><div><span className="eyebrow">SOME MEMORIES HAVE A SOUNDTRACK</span><h1>Find your film’s rhythm.</h1><p>Set the mood. We’ll fit the moments to the music.</p></div><button className="button secondary" disabled={!!job} onClick={() => musicInput.current?.click()}><Upload size={17}/>Upload music</button></div>
          <div className="music-recommendation"><div><strong>{project.musicChosenByUser ? 'Your soundtrack choice' : 'Automatic soundtrack selection'}</strong><p>{project.musicReason || 'VideoBot can choose from this library using your story’s mood, style, tempo, and film length.'}</p></div>
            <button className="button secondary" disabled={!!job || !tracks.length} onClick={chooseNextMusic}><Sparkles size={16}/>Choose for me</button></div>
          <div className="music-filters">
            <Field label="Find music"><input type="search" value={musicQuery} placeholder="Name, artist or tags…" onChange={e => setMusicQuery(e.target.value)}/></Field>
            <Field label="Music genre"><select value={musicGenre} onChange={e => setMusicGenre(e.target.value)}><option value="">All genres</option>{musicTagOptions(tracks, 'genres').map(tag => <option key={tag}>{tag}</option>)}</select></Field>
            <Field label="Music vibe"><select value={musicMood} onChange={e => setMusicMood(e.target.value)}><option value="">All vibes</option>{musicTagOptions(tracks, 'moods').map(tag => <option key={tag}>{tag}</option>)}</select></Field>
            <Field label="Music type"><select value={musicType} onChange={e => setMusicType(e.target.value)}><option value="">All types</option>{musicTagOptions(tracks, 'types').map(tag => <option key={tag}>{tag}</option>)}</select></Field>
          </div><div className="music-results"><span>{visibleTracks.length} of {tracks.length} tracks</span>{(musicQuery || musicGenre || musicMood || musicType) && <button className="text-button" onClick={() => { setMusicQuery(''); setMusicGenre(''); setMusicMood(''); setMusicType(''); }}>Clear music filters</button>}</div>
          {!visibleTracks.length && <p className="muted">No tracks match these filters. Try a broader selection.</p>}
          <div className="music-grid">{visibleTracks.map((t, i) => <article className={'music-card ' + (t.id === project.musicId ? 'selected' : '')} key={t.id}>
            <div className={'album-art art-' + (i % 3)}><Music2 size={38}/><span>{t.uploaded ? 'YOUR SOUNDTRACK' : t.artist === 'VideoBot' ? 'VIDEOBOT ORIGINALS' : 'THE TRAVEL COLLECTION'}</span></div>
            <div className="music-info"><div className="section-heading"><h3>{t.title}</h3>{t.id === project.musicId && <CheckCircle2 size={19}/>}</div>
              <p className="music-artist">{t.artist}</p>{t.description && <p className="music-description">{t.description}</p>}
              <dl className="music-tags"><div><dt>Genre</dt><dd>{t.genres?.join(' · ') || 'Not tagged'}</dd></div><div><dt>Vibe</dt><dd>{t.moods.join(' · ')}</dd></div><div><dt>Type</dt><dd>{t.types?.join(' · ') || 'Not tagged'}</dd></div></dl>
              <div className="pill-row"><span className="pill">{t.bpm} BPM</span><span className="pill">{formatTime(t.duration)}</span></div>
              <MusicPreview track={t}/>
              <button className={'button ' + (t.id === project.musicId ? 'secondary' : 'primary')} disabled={!!job} onClick={() => chooseMusic(t.id, 0)}>{t.id === project.musicId ? 'Selected soundtrack' : 'Use this track'}</button>
              <details className="track-details"><summary>Track details</summary>{t.licenseUrl && <p><a href={import.meta.env.BASE_URL + t.licenseUrl}>Music permissions</a></p>}<p>{t.sourceTitle ? 'Original title: ' + t.sourceTitle : t.title}</p><p>Vocals: {t.vocalStatus && t.vocalStatus !== 'unknown' ? t.vocalStatus : 'not confirmed'}</p>{t.metadataSource && <p>{t.metadataSource}</p>}{t.sourceUrl && <a href={t.sourceUrl} target="_blank" rel="noreferrer">Creator/source listing</a>}</details>
            </div></article>)}</div>
          <button className="text-button" disabled={!!job} onClick={() => chooseMusic(null, 0)}>Use original sound only</button>
          {track && <div className="music-adjust"><div><span className="eyebrow">FINE-TUNE THE GROOVE</span><h3>{track.title}</h3><p className="muted">{track.uploaded ? 'Beat positions are estimates. Adjust the grid if it drifts.' : track.rhythm?.mode === 'tracked' ? 'Pre-analysed beat positions and local tempo are reused. BPM or first-beat edits switch to a manual grid.' : 'Estimated beat positions; adjust the grid if it drifts.'}</p></div>
            {project.customTracks.some(t => t.id === track.id) && catalog.some(t => t.id === track.id && t.rhythm?.mode === 'tracked') && <button className="text-button" disabled={!!job} onClick={() => { mutate(p => ({ ...p, customTracks: p.customTracks.filter(t => t.id !== track.id) })); chooseMusic(track.id); }}>Restore analysed beats</button>}
            <div className="settings-grid"><Field label="Tempo (BPM)"><input type="number" min="30" max="240" defaultValue={track.bpm} key={track.id + track.bpm} disabled={!!job} onBlur={e => {
              const bpm = +e.target.value; if (bpm < 30 || bpm > 240 || bpm === track.bpm) return;
              const updated = setBeatGrid(track, bpm, track.firstBeatOffset);
              mutate(p => ({ ...p, customTracks: [...p.customTracks.filter(t => t.id !== track.id), updated] })); chooseMusic(track.id);
            }}/></Field><Field label="First beat (seconds)"><input type="number" min="0" max={track.duration} step="0.01" defaultValue={track.firstBeatOffset} key={track.id + '-offset-' + track.firstBeatOffset} disabled={!!job} onBlur={e => {
              const offset = +e.target.value; if (offset < 0 || offset >= track.duration || offset === track.firstBeatOffset) return;
              const updated = setBeatGrid(track, track.bpm, offset);
              mutate(p => ({ ...p, customTracks: [...p.customTracks.filter(t => t.id !== track.id), updated] })); chooseMusic(track.id);
            }}/></Field><Field label="Start music at (seconds)"><input type="number" min="0" max={track.duration} step="0.1" value={project.musicOffset} disabled={!!job} onChange={e => chooseMusic(track.id, Math.max(0, +e.target.value))}/></Field></div>
          </div>}
          <p className="muted small-text">The standard soundtrack collection is supplied for VideoBot by the project owner. Your uploaded music stays local. <a href={import.meta.env.BASE_URL + 'music/LICENSE.md'} target="_blank" rel="noreferrer">Music credits and permissions</a></p>
        </>}
        {stage === 'edit' && <>
          <div className="page-heading"><div><span className="eyebrow">THE LITTLE DETAILS MAKE IT YOURS</span><h1>A film that feels like you.</h1><p>{project.shots.length} moments · {formatTime(duration)} · {track?.title || 'Original sound'}{project.settings.chronological ? ' · chronological' : ''}</p></div><button className="button primary" disabled={!!job || !project.shots.length} onClick={() => setStage('export')}><Download size={17}/>Finish film</button></div>
          <Preview project={project} files={files} track={track} seek={seek}/>
          {!!project.shots.length && <><div className="timeline-heading"><h3>Your sequence</h3><button className="text-button" disabled={!!job} onClick={() => setSettingsDialog(true)}><Settings2 size={14}/>Pacing & output</button></div>
            <div className="timeline-strip">{project.shots.map((s, i) => {
              const a = project.assets.find(a => a.id === s.assetId)!;
              return <button className={'timeline-shot ' + (s.id === selectedShot ? 'selected' : '')} key={s.id} aria-label={'Edit shot ' + (i + 1)} style={{ flexGrow: Math.min(s.duration, 12) }} onClick={() => { setSelectedShot(s.id); setSeek({ time: s.timelineStart, serial: seek.serial + 1 }); }}>
                <img src={a.thumbnail} alt=""/><span>{i + 1}{s.locked && <Lock size={11}/>}</span><small>{s.duration.toFixed(1)}s</small>
              </button>;
            })}</div><Waveform track={track} duration={duration} offset={project.musicOffset}/></>}
          {shot && <ShotInspector key={shot.id} shot={shot} asset={project.assets.find(a => a.id === shot.assetId)!} settings={project.settings} save={saveShot} disabled={!!job}
            alternative={() => autoAlternative(shot.id)} refineCrop={() => refineCrop(shot.id)}
            unlock={() => { mutate(p => revise(p, { shots: p.shots.map(s => s.id === shot.id ? { ...s, locked: !s.locked } : s) }, 'Shot lock')); }}
            remove={() => { mutate(p => revise(p, { shots: reflow(p.shots.filter(s => s.id !== shot.id)) }, 'Remove shot')); setSelectedShot(null); invalidateOutput(); }}/>}
          {!project.shots.length && <Empty icon={<Film/>} title="Your first cut is waiting." text="Create a story or a quick local draft to start shaping your film." action={buildLocal} label="Create a local draft" disabled={!!job || !ready.length}/>}
          <p className="muted small-text">Select a shot to trim it, change its caption, or lock a moment. Ask the editor for bigger changes.</p>
        </>}
        {stage === 'export' && <>
          <div className="page-heading"><div><span className="eyebrow">FROM A GOOD TRIP TO A GREAT MEMORY</span><h1>{output ? 'Worth watching again.' : 'Ready for the big screen.'}</h1><p>{output ? 'Your film is ready. Keep a copy, and take the next adventure.' : 'Rendered right here, on your device.'}</p></div></div>
          {output ? <div className="final-film"><video controls src={output.url} aria-label="Finished film"/><div className="film-ready"><CheckCircle2 size={22}/><div><strong>{project.name}</strong><span>{formatTime(duration)} · {size.width} × {size.height} · MP4 · {(output.blob.size / 1024 / 1024).toFixed(1)} MB</span></div></div></div>
            : <div className="export-preview"><Preview project={project} files={files} track={track}/></div>}
          <div className="export-specs"><div><span className="eyebrow">DURATION</span><strong>{formatTime(duration)}</strong></div><div><span className="eyebrow">PICTURE</span><strong>{project.settings.resolution}p <small>/ {project.settings.fps} fps</small></strong></div><div><span className="eyebrow">FORMAT</span><strong>MP4 <small>/ H.264 + AAC</small></strong></div><button className="icon-button" aria-label="Export settings" disabled={!!job} onClick={() => setSettingsDialog(true)}><Settings2 size={20}/></button></div>
          <div className="export-actions">{output ? <button className="button primary large" onClick={() => downloadBlob(output.blob, (project.name || 'VideoBot film') + '.mp4')}><Download size={19}/>Download your film</button>
            : <button className="button primary large" disabled={!!job || !project.shots.length || linked < ready.length} onClick={() => void startExport()}><Clapperboard size={19}/>Render my film</button>}
            <button className="button secondary" onClick={() => exportProject(project)}><Save size={17}/>Download project</button>
            <button className="text-button" disabled={!!job} onClick={() => setStage('edit')}>Keep editing</button></div>
          {'showSaveFilePicker' in window && !output && <label className="check-label direct-file"><input type="checkbox" checked={directFile} onChange={e => setDirectFile(e.target.checked)}/>Write directly to a file for larger exports</label>}
          <p className="privacy-note"><HardDrive size={17}/><span>A project file saves your edit and analyses. Keep your original media so you can relink it later.</span></p>
        </>}
      </main>
      <aside className="chat-panel" aria-label="Video editor chat"><header><span className="assistant-mark"><Sparkles size={18}/></span><div><h2>Your editing partner</h2><p>Tell me what you have in mind.</p></div></header>
        <div className="budget-card"><div><span>AI allowance</span><button className="text-button" disabled={!!job} onClick={() => setSettingsDialog(true)}>{money(spent(project))} <span>/ {money(project.settings.budget)}</span></button></div><div className="budget-track"><span style={{ width: Math.min(100, spent(project) / Math.max(0.0001, project.settings.budget) * 100) + '%' }}/></div><small>Cached analyses keep revisions affordable.</small></div>
        <div className="chat-messages" aria-live="polite"><div className="chat-welcome"><span className="eyebrow">LET’S MAKE SOMETHING GOOD</span><p>A little more adventure?<br/>A moment held a little longer?</p><small>I can help shape the story, choose moments, and fine-tune your edit.</small></div>
          {project.chat.map(c => <div key={c.id} className={'chat-message ' + c.role}><span>{c.role === 'assistant' ? 'VIDEOBOT' : 'YOU'}</span><p>{c.text}</p></div>)}
          {job?.label === 'Your editor is thinking' && <div className="chat-thinking"><LoaderCircle className="spin" size={14}/>Thinking through your edit…</div>}
          <div ref={chatBottom}/></div>
        {!project.chat.length && <div className="chat-suggestions">{['More wildlife, less hotel', 'Make the ending calmer', 'Keep the original sound'].map(text => <button key={text} onClick={() => setMessage(text)}>{text}</button>)}</div>}
        <form className="chat-composer" onSubmit={e => { e.preventDefault(); void sendChat(); }}><textarea aria-label="Message to VideoBot" value={message} maxLength={6000} placeholder="A little more adventure…" onChange={e => setMessage(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!job) void sendChat(); } }}/>
          <div><span>{key ? 'Connected to OpenAI' : 'Connect AI to start editing'}</span><button type="submit" aria-label="Send message" disabled={!!job || !message.trim()}><Sparkles size={15}/>Send</button></div></form>
      </aside></div>
    </div>
    <input ref={mediaInput} className="visually-hidden" type="file" aria-label="Import photos and videos" multiple accept="image/*,video/*,.mkv,.mov,.heic" onChange={e => { onMedia(Array.from(e.target.files || [])); e.target.value = ''; }}/>
    <input ref={folderInput} className="visually-hidden" type="file" aria-label="Import folder" multiple {...{ webkitdirectory: '', directory: '' }} onChange={e => { onMedia(Array.from(e.target.files || [])); e.target.value = ''; }}/>
    <input ref={projectInput} className="visually-hidden" type="file" aria-label="Open saved project" accept=".json" onChange={e => { const file = e.target.files?.[0]; if (file) void run(async () => { const p = refreshSmartFraming(await readProject(file)); commit(p); syncFiles(new Map()); invalidateOutput(); setStage(p.shots.length ? 'edit' : 'import'); notify('Project opened. Select your original files to relink them.'); }, 'Opening project'); e.target.value = ''; }}/>
    <input ref={musicInput} className="visually-hidden" type="file" aria-label="Upload music file" accept="audio/*,.mp3,.wav,.m4a" onChange={e => { const file = e.target.files?.[0]; if (file) void run(async () => { const t = await inspectMusic(file, uid()); mutate(p => ({ ...p, customTracks: [...p.customTracks, t] })); chooseMusic(t.id, 0); notify('Music analyzed. The estimated beat grid can be adjusted below.'); }, 'Listening for the beat'); e.target.value = ''; }}/>
    {keyDialog && <Modal title="A little help from AI" close={() => setKeyDialog(false)}><p>Connect your own OpenAI API key for media analysis, story planning, and editor chat.</p>
      <Field label="OpenAI API key" hint="Kept only in this tab’s memory. It is never included in saved projects."><input type="password" autoComplete="off" value={key} placeholder="Your API key" onChange={e => { setKey(e.target.value); setKeyStatus(''); }}/></Field>
      <p className="muted small-text">Image samples and text are sent to OpenAI. Browser code can access a key used by this page. Your {money(project.settings.budget)} project allowance limits new requests; provider billing can differ from estimates.</p>
      {keyStatus && <p role="status" className="notice">{keyStatus}</p>}
      {!!models.length && <details className="advanced"><summary>Available GPT models ({models.length})</summary><p className="model-list">{models.join(', ')}</p></details>}
      <footer><button className="button secondary" disabled={!key} onClick={() => void client().models().then(ids => { setModels(ids); setKeyStatus('Key verified. Your account can access ' + ids.length + ' GPT models.'); }).catch(e => setKeyStatus(e.message))}>Check connection</button>
        <button className="button primary" onClick={() => setKeyDialog(false)}>{key ? 'Use this key' : 'Continue without AI'}</button></footer>
    </Modal>}
    {settingsDialog && <SettingsDialog value={project.settings} save={saveSettings} close={() => { setSettingsDialog(false); setSettingsRefresh(false); }}
      storageLabel={storage} clearWorkspace={() => {
        if (!window.confirm('Clear the locally saved project, analysis cache, and uploaded music? Original media files are untouched.')) return;
        setSettingsDialog(false); setSettingsRefresh(false);
        void run(async () => { await clearLocalData(); clearMediaCaches(); clearAudioCaches(); commit(newProject()); syncFiles(new Map()); invalidateOutput(); setKey(''); setStage('import'); setStorage(''); }, 'Clearing local workspace');
      }}/>}
    {refreshDialog && <Modal title="Refresh your film" close={() => setRefreshDialog(false)}>
      <p>New memories or a different direction? Update the film while keeping locked moments and your chosen soundtrack.</p>
      <div className="refresh-option"><h3>Update story & preview</h3><p>Analyze new or changed media, reuse completed analyses, write a fresh story, and prepare the timed edit for review. Uses your remaining AI allowance. Render when you’re ready.</p>
        <label className="check-label"><input type="checkbox" checked={forceAnalysis} onChange={e => setForceAnalysis(e.target.checked)}/>Also reanalyze existing media</label>
        <button className="button primary" onClick={() => { setRefreshDialog(false); void automatic(forceAnalysis); }}><Sparkles size={16}/>Update story & preview</button></div>
      <div className="refresh-option"><h3>Apply updated settings</h3><p>Keep your shot selection and story. Update landscape/portrait, resolution, captions, smart framing, audio, and duration, and adjust unlocked cuts to the current music. No AI credits.</p>
        <button className="button secondary" disabled={!project.shots.length} onClick={() => { setRefreshDialog(false); setSettingsRefresh(true); setSettingsDialog(true); }}><Settings2 size={16}/>Apply updated settings</button></div>
      <p className="muted small-text">Preview the changes, then render a new download. Choosing a track in Music already updates timing. Use Update story & preview when you want new footage or a different storyboard. Undo restores an earlier edit.</p>
    </Modal>}
    {asset && <AssetDialog asset={asset} settings={project.settings} linked={files.has(asset.id)} close={() => setSelectedAsset(null)} save={saveAsset} disabled={!!job}
      refine={() => { setSelectedAsset(null); if (!key) setKeyDialog(true); else void run(signal => refineAsset(asset, client(), signal), 'Inspecting highlights'); }}/>}
  </div>;
}
function Empty({ icon, title, text, action, label, disabled }: { icon: React.ReactNode; title: string; text: string; action: () => void; label: string; disabled?: boolean }) {
  return <div className="empty-state"><span>{icon}</span><h2>{title}</h2><p>{text}</p><button className="button secondary" onClick={action} disabled={disabled}>{label}</button></div>;
}
function Waveform({ track, duration, offset }: { track?: Track; duration: number; offset: number }) {
  const markers = musicMarkers(track, duration, offset);
  return <div className="waveform" aria-label="Music waveform and beat markers">
    <div className="wave-label"><span>{track?.title || 'Original sound'}</span><small>{track?.bpm ? track.bpm + (track.rhythm?.mode === 'tracked' ? ' BPM typical' : ' BPM') : ''}</small></div>
    <svg viewBox="0 0 1000 45" preserveAspectRatio="none" role="img" aria-label="Music waveform on the final film timeline">
      {track?.waveform?.length && Array.from({ length: 240 }, (_, i) => {
        const cycle = track.musicalDuration || track.duration, t = (i / 240 * duration + offset) % cycle;
        const value = track.waveform![Math.floor(t / cycle * track.waveform!.length)] || 0;
        return <rect key={i} x={i * 1000 / 240} y={22 - value * 18} width="2.5" height={Math.max(1, value * 36)} rx="1"/>;
      })}
    </svg>
    <div className="beat-caption">Cut targets <span>{track?.rhythm?.mode === 'tracked' ? markers.length ? 'Tracked beats · accents · half-beats' : 'No tracked pulse in this music segment' : track?.rhythm?.mode === 'unmetered' ? 'No reliable pulse found' : track?.rhythm?.mode === 'manual' ? 'Manual grid · derived half-beats' : 'Estimated beats · derived half-beats'}</span></div>
    <svg className="beat-grid" viewBox="0 0 1000 24" preserveAspectRatio="none" role="img" aria-label="Target beats used to time cuts">
      {markers.map((m, i) => <line key={i} x1={m.time / Math.max(.01, duration) * 1000} x2={m.time / Math.max(.01, duration) * 1000}
        y1={m.kind === 'subdivision' ? 16 : m.strength >= .65 ? 1 : 8} y2="23"
        className={m.kind === 'subdivision' ? 'subdivision ' + m.evidence : m.strength >= .65 ? 'beat accent' : 'beat'}>
        <title>{m.time.toFixed(2)} seconds · {m.kind === 'beat' ? m.evidence + (m.strength >= .65 ? ' accent' : ' beat') : m.evidence === 'onset' ? 'onset-supported half-beat' : 'interpolated half-beat'}</title></line>)}
    </svg>{markers.length > 0 && <div className="beat-legend">Tall: accent · Short: half-beat · Dotted: interpolated · Accents are not bar markers</div>}<div className="timeline-ruler"><span>0:00</span><span>{formatTime(duration / 2)}</span><span>{formatTime(duration)}</span></div>
  </div>;
}
