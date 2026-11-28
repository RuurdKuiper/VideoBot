let worker: Worker | null = null;
let serial = 0;
const pending = new Map<number, { resolve: (result: any) => void; reject: (error: Error) => void }>();
export function features<T>(type: 'image' | 'audio' | 'quality', data: object, transfer: Transferable[] = []): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./features.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = pending.get(data.id); pending.delete(data.id);
      if (data.error) p?.reject(new Error(data.error)); else p?.resolve(data.result);
    };
    worker.onerror = () => { for (const p of pending.values()) p.reject(new Error('Background analysis failed.')); pending.clear(); };
  }
  const id = ++serial;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker!.postMessage({ id, type, data }, transfer); });
}
