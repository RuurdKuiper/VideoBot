import { deviceLimits } from './performance';
type Slot = { worker: Worker; pending: Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }> };
const slots: Slot[] = [];
let serial = 0;
export function features<T>(type: 'image' | 'audio' | 'quality', data: object, transfer: Transferable[] = []): Promise<T> {
  if (slots.length < deviceLimits().workers) {
    const slot: Slot = { worker: new Worker(new URL('./features.worker.ts', import.meta.url), { type: 'module' }), pending: new Map() };
    slot.worker.onmessage = ({ data }) => {
      const p = slot.pending.get(data.id); slot.pending.delete(data.id);
      if (data.error) p?.reject(new Error(data.error)); else p?.resolve(data.result);
    };
    slot.worker.onerror = () => {
      for (const p of slot.pending.values()) p.reject(new Error('Background analysis failed.'));
      slot.pending.clear(); slot.worker.terminate(); const index = slots.indexOf(slot); if (index >= 0) slots.splice(index, 1);
    };
    slots.push(slot);
  }
  const slot = slots.reduce((best, s) => s.pending.size < best.pending.size ? s : best);
  const id = ++serial;
  return new Promise((resolve, reject) => { slot.pending.set(id, { resolve, reject }); slot.worker.postMessage({ id, type, data }, transfer); });
}
