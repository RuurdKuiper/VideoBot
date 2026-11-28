import { dimensions, type Project, type Track } from './domain';
import { decodeAudio, trackBlob, type PCM } from './audio';
import { checkAbort, loadPhoto } from './media';
import { renderVideo } from './render-engine';
export { paintFrame } from './composition';

// A worker is optional. Probe before opening any output, and never silently repeat a failed render.
export async function exportVideo(project: Project, files: Map<string, File>, track: Track | undefined,
  onProgress: (fraction: number, label: string) => void, signal: AbortSignal, destination?: FileSystemFileHandle): Promise<Blob> {
  checkAbort(signal);
  const { width, height } = dimensions(project.settings);
  if (!project.shots.length) throw new Error('Create a draft before exporting.');
  if (!destination && Math.max(1_000_000, width * height * project.settings.fps * .13) / 8 * (project.shots.at(-1)!.timelineStart + project.shots.at(-1)!.duration) > 600 * 1024 * 1024)
    throw new Error('This export is large. Enable direct-to-file export or lower the resolution/duration.');
  for (const shot of project.shots) if (!files.has(shot.assetId)) throw new Error('Relink all selected media before exporting.');
  onProgress(0, 'Preparing music and encoders');
  const buffer = track ? await decodeAudio(await trackBlob(track)) : null;
  const music: PCM | null = buffer ? { sampleRate: buffer.sampleRate,
    channels: Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, ch) => buffer.getChannelData(ch)) } : null;
  checkAbort(signal);
  let worker: Worker | undefined;
  try {
    if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
      worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
      const candidate = worker;
      const supported = await new Promise<boolean>(resolve => {
        const timer = setTimeout(() => resolve(false), 5000);
        candidate.onmessage = ({ data }) => { if (data.type === 'ready') { clearTimeout(timer); resolve(data.supported); } };
        candidate.onerror = () => { clearTimeout(timer); resolve(false); };
        candidate.postMessage({ type: 'probe', settings: project.settings });
      });
      checkAbort(signal);
      if (supported) {
        const result = await new Promise<Blob | null>((resolve, reject) => {
          let cancelTimer: ReturnType<typeof setTimeout> | undefined, finished = false;
          const finish = (error: Error | null, blob: Blob | null = null) => {
            if (finished) return; finished = true; clearTimeout(cancelTimer); signal.removeEventListener('abort', cancel);
            if (error) reject(error); else resolve(blob);
          };
          const cancel = () => {
            candidate.postMessage({ type: 'cancel' });
            cancelTimer = setTimeout(() => finish(new DOMException('Cancelled', 'AbortError')), 5000);
          };
          candidate.onmessage = ({ data }) => {
            if (data.type === 'progress') onProgress(data.fraction, data.label);
            else if (data.type === 'done') finish(signal.aborted ? new DOMException('Cancelled', 'AbortError') : null, data.blob);
            else if (data.type === 'error') finish(Object.assign(new Error(data.message), { name: data.name }));
            else if (data.type === 'photo') void loadPhoto(files.get(data.assetId)!).then(bitmap => {
              if (finished || signal.aborted) { bitmap.close(); return; }
              candidate.postMessage({ type: 'photo', id: data.id, bitmap }, [bitmap]);
            }).catch(error => { if (!finished) candidate.postMessage({ type: 'photo', id: data.id, error: (error as Error).message }); });
          };
          candidate.onerror = () => finish(new Error('Background rendering stopped. Retry the export or use a lower resolution.'));
          signal.addEventListener('abort', cancel, { once: true });
          try {
            // Copy the few music planes for transfer; the reusable main-thread music cache stays intact.
            const pcm = music ? { sampleRate: music.sampleRate, channels: music.channels.map(c => c.slice()) } : null;
            const selected = new Set(project.shots.map(s => s.assetId));
            const renderProject = { ...project, history: [], chat: [], usage: [], story: null, customTracks: [],
              assets: project.assets.filter(a => selected.has(a.id)).map(a => ({ ...a, thumbnail: '', samples: undefined, analysis: undefined, technical: undefined })) };
            const selectedFiles = new Map([...files].filter(([id]) => selected.has(id)));
            candidate.postMessage({ type: 'render', project: renderProject, files: selectedFiles, track, destination, music: pcm }, pcm?.channels.map(c => c.buffer) ?? []);
            if (signal.aborted) cancel();
          } catch (error) {
            // Some file-picker shims/older browsers cannot clone a handle. No render has started.
            if ((error as Error).name === 'DataCloneError') finish(null); else finish(error as Error);
          }
        });
        if (result) return result;
      }
    }
  } finally { worker?.terminate(); }
  checkAbort(signal);
  return renderVideo(project, files, track, onProgress, signal, destination, music);
}
