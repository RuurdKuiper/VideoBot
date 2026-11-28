import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import exifr from 'exifr';
import type { Asset, Sample, Settings, TechnicalQuality } from './domain';
import { features } from './worker';
import { BoundedCache, decodeQueue } from './performance';
import type { imageFeatures } from './features';
import { qualityCandidates, type QualityFrame, type assessQualityFrames } from './quality';

export const isPhoto = (file: File) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|heic|heif|gif)$/i.test(file.name);
export const isMedia = (file: File) => isPhoto(file) || file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(file.name);
export function checkAbort(signal?: AbortSignal) { if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError'); }
export const inputFor = (file: File) => new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
const photoCache = new BoundedCache<Blob, ImageBitmap>(96 * 1024 * 1024, 6, b => b.close());
const photoSamples = new BoundedCache<string, Blob>(24 * 1024 * 1024, 250);
const frameSamples = new BoundedCache<string, Sample>(24 * 1024 * 1024, 500);
const sampleCache = new BoundedCache<string, Sample[]>(24 * 1024 * 1024, 120);
export function clearMediaCaches() { photoCache.clear(); photoSamples.clear(); frameSamples.clear(); sampleCache.clear(); }
export async function loadPhoto(file: Blob): Promise<ImageBitmap> {
  const cached = photoCache.get(file);
  if (cached) return createImageBitmap(cached);
  const bitmap = await decodePhoto(file);
  const bytes = bitmap.width * bitmap.height * 4;
  if (bytes <= 96 * 1024 * 1024) {
    const copy = await createImageBitmap(bitmap);
    photoCache.set(file, copy, bytes);
  }
  return bitmap;
}
async function decodePhoto(file: Blob): Promise<ImageBitmap> {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    // Some browsers display SVG/other images but cannot create an ImageBitmap directly from their Blob.
    const url = URL.createObjectURL(file), image = new Image();
    try {
      image.src = url; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      if (!canvas.width || !canvas.height) throw new Error('Image dimensions are unavailable.');
      canvas.getContext('2d')!.drawImage(image, 0, 0);
      return await createImageBitmap(canvas);
    } finally { URL.revokeObjectURL(url); }
  }
}
export async function fingerprint(file: File): Promise<string> {
  const size = 65536;
  const parts = file.size < size * 3 ? [await file.arrayBuffer()]
    : await Promise.all([file.slice(0, size).arrayBuffer(), file.slice(Math.floor(file.size / 2), Math.floor(file.size / 2) + size).arrayBuffer(),
      file.slice(-size).arrayBuffer()]);
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0) + 8);
  let position = 8; new DataView(bytes.buffer).setBigUint64(0, BigInt(file.size));
  for (const part of parts) { bytes.set(new Uint8Array(part), position); position += part.byteLength; }
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
}
function thumbnail(image: CanvasImageSource, width: number, height: number, max = 640) {
  const scale = Math.min(1, max / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const validDate = (v: unknown) => {
  const date = v instanceof Date ? v : typeof v === 'string' ? new Date(v) : null;
  return date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
};
export async function inspectFile(file: File, signal?: AbortSignal): Promise<Asset> {
  checkAbort(signal);
  const id = await fingerprint(file);
  const base: Asset = { id, name: file.name, size: file.size, lastModified: file.lastModified, kind: isPhoto(file) ? 'photo' : 'video',
    width: 1, height: 1, duration: 0, firstTimestamp: 0, captureDate: validDate(new Date(file.lastModified)),
    dateSource: 'file', included: true, mustUse: false, status: 'ready', thumbnail: '', hasAudio: false };
  try {
    if (isPhoto(file)) {
      const bitmap = await loadPhoto(file);
      base.width = bitmap.width; base.height = bitmap.height;
      base.thumbnail = thumbnail(bitmap, bitmap.width, bitmap.height).toDataURL('image/jpeg', 0.76);
      const small = Math.max(bitmap.width, bitmap.height) <= 768 ? file : await new Promise<Blob | null>(resolve => thumbnail(bitmap, bitmap.width, bitmap.height, 768).toBlob(resolve, 'image/jpeg', .8));
      if (small) photoSamples.set(id, small, small.size);
      bitmap.close();
      try {
        const metadata = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate', 'OffsetTimeOriginal'] });
        const date = validDate(metadata?.DateTimeOriginal || metadata?.CreateDate);
        if (date) { base.captureDate = date; base.dateSource = 'capture'; }
      } catch { /* Images without EXIF remain explicitly marked as file-date fallback. */ }
    } else {
      const input = inputFor(file);
      try {
        const track = await input.getPrimaryVideoTrack();
        if (!track || !await track.canDecode()) throw new Error('This browser cannot decode this video. Export an H.264 MP4 from Photos and try again.');
        base.width = await track.getDisplayWidth(); base.height = await track.getDisplayHeight();
        base.rotation = await track.getRotation(); base.codec = (await track.getCodecParameterString()) ?? undefined;
        base.firstTimestamp = await track.getFirstTimestamp();
        base.duration = Math.max(0, await track.computeDuration() - base.firstTimestamp);
        base.hasAudio = !!await input.getPrimaryAudioTrack(); base.hdr = await track.hasHighDynamicRange();
        const metadata = await input.getMetadataTags();
        const date = validDate(metadata.raw?.['com.apple.quicktime.creationdate']) || validDate(metadata.date) || validDate(metadata.creationTime);
        if (date) { base.captureDate = date; base.dateSource = 'container'; }
        const sink = new CanvasSink(track, { width: Math.min(base.width, 640), poolSize: 1 });
        const frame = await sink.getCanvas(base.firstTimestamp + Math.min(0.1, base.duration / 2));
        if (!frame) throw new Error('No video frames could be read.');
        base.thumbnail = thumbnail(frame.canvas, frame.canvas.width, frame.canvas.height).toDataURL('image/jpeg', 0.76);
        if (base.hdr) base.issue = 'HDR source: export is SDR. Check colors in the preview.';
      } finally { input.dispose(); }
    }
    checkAbort(signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    base.status = 'unsupported'; base.included = false;
    base.issue = isPhoto(file) ? 'This image cannot be decoded in this browser. Convert HEIC/RAW to JPEG or PNG and relink it.'
      : error instanceof Error ? error.message : 'Could not read this file.';
  }
  return base;
}
// Contiguous short sequences provide motion evidence; distant stills do not. Long sources are sampled, not exhaustively scanned.
export async function assessAsset(asset: Asset, file: File, signal?: AbortSignal, profile: 'quick' | 'thorough' = 'thorough'): Promise<TechnicalQuality> {
  return decodeQueue.run(() => assessAssetInner(asset, file, signal, profile), signal);
}
async function assessAssetInner(asset: Asset, file: File, signal: AbortSignal | undefined, profile: 'quick' | 'thorough'): Promise<TechnicalQuality> {
  checkAbort(signal);
  const result: TechnicalQuality = { version: 1, profile, inspectedFrames: 0, windows: [] };
  const measure = async (frames: QualityFrame[], width: number, height: number, start: number, end: number) => {
    checkAbort(signal);
    const metrics = await features<ReturnType<typeof assessQualityFrames>>('quality', { frames, width, height }, frames.map(f => f.pixels.buffer));
    checkAbort(signal);
    result.inspectedFrames += frames.length;
    result.windows.push({ id: 'w' + result.windows.length, start, end, ...metrics });
  };
  if (asset.kind === 'photo') {
    const bitmap = await loadPhoto(photoSamples.get(asset.id) ?? file);
    try {
      const canvas = thumbnail(bitmap, bitmap.width, bitmap.height, 192);
      const pixels = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data;
      await measure([{ time: 0, pixels }], canvas.width, canvas.height, 0, 0);
    } finally { bitmap.close(); }
  } else {
    const input = inputFor(file);
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error('Video track missing.');
      const factor = Math.min(1, 96 / Math.max(asset.width, asset.height));
      const width = Math.max(1, Math.round(asset.width * factor)), height = Math.max(1, Math.round(asset.height * factor));
      const sink = new CanvasSink(track, { width, height, fit: 'fill', poolSize: 1 });
      const n = Math.max(1, Math.min(profile === 'quick' ? 3 : 8, Math.ceil(asset.duration / 2)));
      const span = Math.min(profile === 'quick' ? 1.5 : 2, asset.duration);
      for (let i = 0; i < n; i++) {
        const start = n === 1 ? 0 : i * (asset.duration - span) / (n - 1), end = Math.min(asset.duration, start + span);
        const count = Math.max(1, Math.ceil(span * (profile === 'quick' ? 6 : 8)));
        const times = Array.from({ length: count }, (_, j) => asset.firstTimestamp + start + j * span / count);
        const frames: QualityFrame[] = [];
        for await (const frame of sink.canvasesAtTimestamps(times)) {
          checkAbort(signal);
          if (frame) frames.push({ time: Math.max(0, frame.timestamp - asset.firstTimestamp),
            pixels: frame.canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height).data });
        }
        if (frames.length) await measure(frames, width, height, start, end);
      }
    } finally { input.dispose(); }
  }
  return result;
}
export async function sampleAsset(asset: Asset, file: File, count: number, signal?: AbortSignal, times?: number[], settings?: Settings): Promise<Sample[]> {
  const cacheKey = JSON.stringify([asset.id, count, times ?? null, settings?.analysisDepth ?? null, settings ? qualityCandidates(asset, settings).map(w => [w.start, w.end]) : null]);
  checkAbort(signal);
  const cached = sampleCache.get(cacheKey);
  if (cached) return cached;
  return decodeQueue.run(async () => {
    const result = await sampleAssetInner(asset, file, count, signal, times, settings);
    checkAbort(signal);
    sampleCache.set(cacheKey, result, result.reduce((n, s) => n + s.image.length * 2, 0));
    return result;
  }, signal);
}
async function sampleAssetInner(asset: Asset, file: File, count: number, signal?: AbortSignal, times?: number[], settings?: Settings): Promise<Sample[]> {
  const samples: Sample[] = [];
  const collect = async (canvas: HTMLCanvasElement, time: number) => {
    const small = thumbnail(canvas, canvas.width, canvas.height, 64);
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    const pixels = ctx.getImageData(0, 0, small.width, small.height).data;
    const stats = await features<ReturnType<typeof imageFeatures>>('image', { pixels, width: small.width, height: small.height }, [pixels.buffer]);
    samples.push({ time, image: canvas.toDataURL('image/jpeg', 0.72), quality: stats.quality });
  };
  if (asset.kind === 'photo') {
    const bitmap = await loadPhoto(photoSamples.get(asset.id) ?? file);
    try { await collect(thumbnail(bitmap, bitmap.width, bitmap.height, 768), 0); }
    finally { bitmap.close(); }
  } else {
    const scanCount = times ? times.length : Math.min(settings?.analysisDepth === 'quick' ? 12 : 24, Math.max(count * (settings?.analysisDepth === 'quick' ? 1 : 3), Math.ceil(asset.duration / 3)));
    const windows = settings ? qualityCandidates(asset, settings) : [];
    const positions = (times ?? (windows.length ? windows.flatMap(w => Array.from({ length: Math.max(3, Math.ceil(scanCount / windows.length)) }, (_, i) =>
      Math.min(asset.duration - .001, w.start + (i + .5) * (w.end - w.start) / Math.max(3, Math.ceil(scanCount / windows.length)))))
      : Array.from({ length: Math.max(2, scanCount) }, (_, i) => Math.min(asset.duration - .001, (i + .5) * asset.duration / Math.max(2, scanCount))))).sort((a, b) => a - b);
    const frameKey = (t: number) => asset.id + ':768:' + t.toFixed(4);
    // Cache individual sampled frames too: a closer pass may overlap a previous sampling pattern.
    const frames = positions.map(t => frameSamples.get(frameKey(t)));
    const missing = positions.map((time, index) => ({ time, index })).filter(p => !frames[p.index]);
    if (missing.length) {
      const input = inputFor(file);
      try {
        const track = await input.getPrimaryVideoTrack();
        if (!track) throw new Error('Video track missing.');
        const sink = new CanvasSink(track, { width: Math.min(768, asset.width), poolSize: 1 });
        let cursor = 0;
        for await (const frame of sink.canvasesAtTimestamps(missing.map(p => p.time + asset.firstTimestamp))) {
          checkAbort(signal);
          const requested = missing[cursor++];
          if (frame) {
            await collect(thumbnail(frame.canvas, frame.canvas.width, frame.canvas.height, 768), Math.max(0, frame.timestamp - asset.firstTimestamp));
            const sample = samples.pop()!;
            frames[requested.index] = sample; frameSamples.set(frameKey(requested.time), sample, sample.image.length * 2);
          }
        }
      } finally { input.dispose(); }
    }
    samples.push(...frames.filter((f): f is Sample => !!f));
  }
  if (asset.kind === 'video' && !times && samples.length > count) {
    // Prefer clear samples within chronological bins; raw visual change can reward camera shake.
    return Array.from({ length: count }, (_, bin) => {
      const start = Math.floor(bin * samples.length / count), end = Math.floor((bin + 1) * samples.length / count);
      let best = start;
      for (let i = start + 1; i < end; i++)
        if (samples[i].quality > samples[best].quality) best = i;
      return samples[best];
    });
  }
  return samples;
}
