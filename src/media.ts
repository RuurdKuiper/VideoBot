import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import exifr from 'exifr';
import type { Asset, Sample } from './domain';
import { features } from './worker';
import type { imageFeatures } from './features';

export const isPhoto = (file: File) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|heic|heif|gif)$/i.test(file.name);
export const isMedia = (file: File) => isPhoto(file) || file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(file.name);
export function checkAbort(signal?: AbortSignal) { if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError'); }
export const inputFor = (file: File) => new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
export async function loadPhoto(file: Blob): Promise<ImageBitmap> {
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
      base.thumbnail = thumbnail(bitmap, bitmap.width, bitmap.height).toDataURL('image/jpeg', 0.76); bitmap.close();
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
export async function sampleAsset(asset: Asset, file: File, count: number, signal?: AbortSignal, times?: number[]): Promise<Sample[]> {
  checkAbort(signal);
  const samples: Sample[] = [];
  const novelty: number[] = [];
  let previousSignature: number[] | null = null;
  const collect = async (canvas: HTMLCanvasElement, time: number) => {
    const small = thumbnail(canvas, canvas.width, canvas.height, 64);
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    const pixels = ctx.getImageData(0, 0, small.width, small.height).data;
    const stats = await features<ReturnType<typeof imageFeatures>>('image', { pixels, width: small.width, height: small.height }, [pixels.buffer]);
    novelty.push(previousSignature ? stats.signature.reduce((sum, v, i) => sum + Math.abs(v - (previousSignature![i] || 0)), 0) / Math.max(1, stats.signature.length) : 0);
    previousSignature = stats.signature;
    samples.push({ time, image: canvas.toDataURL('image/jpeg', 0.72), quality: stats.quality });
  };
  if (asset.kind === 'photo') {
    const bitmap = await loadPhoto(file);
    try { await collect(thumbnail(bitmap, bitmap.width, bitmap.height, 768), 0); }
    finally { bitmap.close(); }
  } else {
    const input = inputFor(file);
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error('Video track missing.');
      const sink = new CanvasSink(track, { width: Math.min(768, asset.width), poolSize: 1 });
      const scanCount = times ? times.length : Math.min(24, Math.max(count * 3, Math.ceil(asset.duration / 3)));
      const positions = (times ?? Array.from({ length: Math.max(2, scanCount) }, (_, i) =>
        Math.min(asset.duration - 0.001, (i + 0.5) * asset.duration / Math.max(2, scanCount)))).sort((a, b) => a - b);
      let i = 0;
      for await (const frame of sink.canvasesAtTimestamps(positions.map(t => t + asset.firstTimestamp))) {
        checkAbort(signal);
        if (frame) await collect(thumbnail(frame.canvas, frame.canvas.width, frame.canvas.height, 768), Math.max(0, frame.timestamp - asset.firstTimestamp));
        i++;
      }
    } finally { input.dispose(); }
  }
  if (asset.kind === 'video' && !times && samples.length > count) {
    // Pick sharp, visually distinct moments inside chronological coverage bins.
    return Array.from({ length: count }, (_, bin) => {
      const start = Math.floor(bin * samples.length / count), end = Math.floor((bin + 1) * samples.length / count);
      let best = start;
      for (let i = start + 1; i < end; i++)
        if (samples[i].quality + novelty[i] * 0.8 > samples[best].quality + novelty[best] * 0.8) best = i;
      return samples[best];
    });
  }
  return samples;
}
