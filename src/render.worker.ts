import { canEncodeVideo } from 'mediabunny';
import { dimensions, type Project, type Track } from './domain';
import { renderVideo } from './render-engine';
import type { PCM } from './audio';
const scope = self as unknown as { onmessage: ((event: MessageEvent) => void) | null; postMessage: (message: unknown) => void };
let controller: AbortController | undefined, serial = 0;
const photos = new Map<number, { resolve: (bitmap: ImageBitmap) => void; reject: (error: Error) => void }>();
scope.onmessage = async ({ data }) => {
  if (data.type === 'probe') {
    try {
      const { width, height } = dimensions(data.settings);
      const supported = typeof OffscreenCanvas !== 'undefined' && typeof VideoEncoder !== 'undefined'
        && !!new OffscreenCanvas(2, 2).getContext('2d') && await canEncodeVideo('avc', { width, height });
      scope.postMessage({ type: 'ready', supported });
    } catch { scope.postMessage({ type: 'ready', supported: false }); }
  } else if (data.type === 'photo') {
    const pending = photos.get(data.id); photos.delete(data.id);
    if (data.error) pending?.reject(new Error(data.error)); else pending?.resolve(data.bitmap);
  } else if (data.type === 'cancel') {
    controller?.abort();
    for (const pending of photos.values()) pending.reject(new DOMException('Cancelled', 'AbortError'));
    photos.clear();
  } else if (data.type === 'render') {
    controller = new AbortController();
    try {
      const blob = await renderVideo(data.project as Project, data.files, data.track as Track | undefined,
        (fraction, label) => scope.postMessage({ type: 'progress', fraction, label }), controller.signal, data.destination,
        data.music as PCM | null, file => new Promise((resolve, reject) => {
          const id = ++serial; photos.set(id, { resolve, reject }); scope.postMessage({ type: 'photo', id, assetId: [...(data.files as Map<string, File>)].find(([, source]) => source === file)?.[0] });
        }));
      scope.postMessage({ type: 'done', blob });
    } catch (error) {
      scope.postMessage({ type: 'error', message: (error as Error).message, name: (error as Error).name });
    }
  }
};
