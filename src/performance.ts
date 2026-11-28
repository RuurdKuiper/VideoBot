// Shared bounds: network requests may overlap, expensive source decoding stays modest.
export const deviceLimits = () => {
  const cpu = typeof navigator === 'undefined' ? 4 : navigator.hardwareConcurrency || 4;
  const memory = typeof navigator === 'undefined' ? 4 : (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return { decoders: cpu >= 8 && memory >= 4 ? 2 : 1, requests: cpu >= 8 && memory >= 4 ? 4 : 2,
    workers: cpu >= 8 && memory >= 4 ? 2 : 1 };
};
export class Semaphore {
  private active = 0;
  private waiting: Array<() => void> = [];
  constructor(private limit: number) {}
  resize(limit: number) { this.limit = Math.max(1, limit); this.drain(); }
  private drain() {
    while (this.waiting.length && this.active < this.limit) { this.active++; this.waiting.shift()!(); }
  }
  async run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (this.active >= this.limit) await new Promise<void>((resolve, reject) => {
      const ready = () => { signal?.removeEventListener('abort', abort); resolve(); };
      const abort = () => { this.waiting = this.waiting.filter(w => w !== ready); reject(new DOMException('Cancelled', 'AbortError')); };
      this.waiting.push(ready); signal?.addEventListener('abort', abort, { once: true });
    });
    else this.active++;
    try {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      return await task();
    } finally {
      this.active--; this.drain();
    }
  }
}
export const decodeQueue = new Semaphore(deviceLimits().decoders);
export class BoundedCache<K, V> {
  private entries = new Map<K, { value: V; bytes: number }>();
  private bytes = 0;
  constructor(private maxBytes: number, private maxEntries: number, private dispose?: (value: V) => void) {}
  get(key: K): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key); this.entries.set(key, entry); return entry.value;
  }
  set(key: K, value: V, bytes: number): boolean {
    this.delete(key);
    if (bytes > this.maxBytes) return false;
    while (this.entries.size >= this.maxEntries || this.bytes + bytes > this.maxBytes) this.delete(this.entries.keys().next().value!);
    this.entries.set(key, { value, bytes }); this.bytes += bytes; return true;
  }
  delete(key: K) { const entry = this.entries.get(key); if (entry) { this.bytes -= entry.bytes; this.entries.delete(key); this.dispose?.(entry.value); } }
  clear() { for (const key of this.entries.keys()) this.delete(key); }
}

export async function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}
