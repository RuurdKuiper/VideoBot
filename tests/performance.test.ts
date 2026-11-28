import { describe, expect, it } from 'vitest';
import { BoundedCache, Semaphore } from '../src/performance';
import { SettingsSchema, defaults } from '../src/domain';
import { analysisKey, legacyAnalysisKeys, analysisCacheKeys } from '../src/openai';
describe('bounded work and compatible analysis settings', () => {
  it('runs independent work up to the bound and releases slots after errors', async () => {
    const queue = new Semaphore(2); let active = 0, peak = 0;
    await Promise.allSettled(Array.from({ length: 9 }, (_, i) => queue.run(async () => {
      peak = Math.max(peak, ++active); await new Promise(r => setTimeout(r, 1)); active--;
      if (i === 2) throw Error('failed');
    })));
    expect(peak).toBe(2); expect(active).toBe(0);
    expect(await queue.run(async () => 42)).toBe(42);
  });
  it('cancels queued work without starting it or losing capacity', async () => {
    const queue = new Semaphore(1); let finish!: () => void, started = false;
    const first = queue.run(() => new Promise<void>(resolve => { finish = resolve; }));
    const controller = new AbortController();
    const next = queue.run(async () => { started = true; }, controller.signal);
    controller.abort(); await expect(next).rejects.toHaveProperty('name', 'AbortError');
    finish(); await first; expect(started).toBe(false);
    expect(await queue.run(async () => 'free')).toBe('free');
  });
  it('reduces concurrency without interrupting active work or admitting another job early', async () => {
    const queue = new Semaphore(2), finish: Array<() => void> = [];
    const first = queue.run(() => new Promise<void>(r => finish.push(r)));
    const second = queue.run(() => new Promise<void>(r => finish.push(r)));
    queue.resize(1); let started = false;
    const third = queue.run(async () => { started = true; });
    finish[0](); await first; expect(started).toBe(false);
    finish[1](); await second; await third; expect(started).toBe(true);
  });
  it('evicts least-recently-used resources by both byte and count limits', () => {
    const disposed: number[] = [], cache = new BoundedCache<string, number>(10, 2, n => disposed.push(n));
    cache.set('a', 1, 4); cache.set('b', 2, 4); cache.get('a'); cache.set('c', 3, 4);
    expect(cache.get('b')).toBeUndefined(); expect(disposed).toEqual([2]);
    expect(cache.set('oversized', 9, 11)).toBe(false); expect(cache.get('a')).toBe(1);
    cache.set('d', 4, 8); expect(cache.get('a')).toBeUndefined(); expect(cache.get('c')).toBeUndefined();
    cache.clear(); expect(disposed).toEqual([2, 3, 1, 4]);
  });
  it('reads old projects as thorough and keeps quick analysis separate', () => {
    const old = { ...defaults } as any; delete old.analysisDepth; delete old.analysisConcurrency;
    expect(SettingsSchema.parse(old)).toMatchObject({ analysisDepth: 'thorough', analysisConcurrency: 0 });
    const asset = { id: 'same-source' } as any;
    expect(analysisKey(asset, defaults)).not.toBe(analysisKey(asset, { ...defaults, analysisDepth: 'quick' }));
    expect(legacyAnalysisKeys(asset, { ...defaults, analysisDepth: 'quick' })).toEqual([]);
    expect(legacyAnalysisKeys(asset, defaults).length).toBeGreaterThan(0);
    expect(analysisCacheKeys(asset, { ...defaults, analysisDepth: 'quick' })).toContain(analysisKey(asset, defaults));
    expect(analysisCacheKeys(asset, defaults)).not.toContain(analysisKey(asset, { ...defaults, analysisDepth: 'quick' }));
  });
});
