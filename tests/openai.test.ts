import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AnalysisResponseSchema, FramingResponseSchema, StoryResponseSchema, defaults, type Usage } from '../src/domain';
import { OpenAIClient, BudgetError, EditResponseSchema, AlternativeResponseSchema } from '../src/openai';

afterEach(() => vi.unstubAllGlobals());
const schema = z.object({ message: z.string() });
describe('OpenAI request allowance and metering', () => {
  it('keeps all response-object properties required for strict structured output, with explicit nulls', () => {
    const visit = (node: any) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'object') {
        expect(node.required?.slice().sort()).toEqual(Object.keys(node.properties).sort());
        expect(node.additionalProperties).toBe(false);
      }
      for (const child of Object.values(node)) if (Array.isArray(child)) child.forEach(visit); else if (typeof child === 'object') visit(child);
    };
    for (const schema of [AnalysisResponseSchema, FramingResponseSchema, StoryResponseSchema, EditResponseSchema, AlternativeResponseSchema]) visit(z.toJSONSchema(schema));
  });
  it('refuses a request before network access when its reservation exceeds the allowance', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    const client = new OpenAIClient('test-key', { ...defaults, budget: 0 }, () => 0, () => {});
    await expect(client.request('test', schema, '', '')).rejects.toBeInstanceOf(BudgetError);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('reserves in-flight requests and prevents concurrent overspending', async () => {
    let finish: (r: Response) => void = () => {};
    const fetch = vi.fn(() => new Promise<Response>(r => { finish = r; })); vi.stubGlobal('fetch', fetch);
    const client = new OpenAIClient('test-key', { ...defaults, budget: 0.002 }, () => 0, () => {});
    const first = client.request('test', schema, '', '');
    await expect(client.request('test', schema, '', '')).rejects.toBeInstanceOf(BudgetError);
    finish(new Response(JSON.stringify({ status: 'completed', usage: { input_tokens: 200, output_tokens: 100 },
      output: [{ content: [{ type: 'output_text', text: '{"message":"done"}' }] }] })));
    await first;
  });
  it('records billed usage even when the response is incomplete', async () => {
    const entries: Usage[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 'incomplete', usage: { input_tokens: 1000, output_tokens: 2000 }, output: [] }))));
    const client = new OpenAIClient('test-key', defaults, () => 0, u => entries.push(u));
    await expect(client.request('test', schema, '', '')).rejects.toThrow('response allowance');
    expect(entries[0].cost).toBeCloseTo(0.0011);
  });
  it('charges a conservative estimate for an uncertain network outcome instead of retrying it', async () => {
    const entries: Usage[] = [], fetch = vi.fn(async () => { throw new TypeError('Network failed'); }); vi.stubGlobal('fetch', fetch);
    const client = new OpenAIClient('test-key', defaults, () => 0, u => entries.push(u));
    await expect(client.request('test', schema, '', '')).rejects.toThrow('Network');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(entries[0].estimated).toBe(true);
    expect(entries[0].cost).toBeGreaterThan(0);
  });
  it('sends structured, non-stored requests without putting the key in the request body', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ status: 'completed', usage: { input_tokens: 1, output_tokens: 1 },
      output: [{ content: [{ type: 'output_text', text: '{"message":"ok"}' }] }] }))); vi.stubGlobal('fetch', fetch);
    const client = new OpenAIClient('test-key', defaults, () => 0, () => {});
    await client.request('test', schema, '', '');
    const body = String((fetch.mock.calls[0] as any)[1].body);
    expect(body).not.toContain('test-key'); expect(JSON.parse(body).store).toBe(false);
    expect(JSON.parse(body).reasoning).toEqual({ effort: 'none' });
    expect(JSON.parse(body).text.format.strict).toBe(true);
  });
  it('reports the failed task, model and provider request ID without leaking the key or retrying a rejected prompt', async () => {
    const entries: Usage[] = [];
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: { code: 'invalid_prompt', message: 'Rejected prompt test-key' } }),
      { status: 400, headers: { 'x-request-id': 'req_story_test' } }));
    vi.stubGlobal('fetch', fetch);
    const client = new OpenAIClient('test-key', defaults, () => 0, u => entries.push(u));
    const error = await client.request('Plan story', schema, '', '', [], true).catch(error => error);
    expect(error.message).toContain('OpenAI 400 during Plan story (' + defaults.plannerModel + ')');
    expect(error.message).toContain('Request ID: req_story_test'); expect(error.message).not.toContain('test-key');
    expect(fetch).toHaveBeenCalledTimes(1); expect(entries).toHaveLength(0);
  });
  it('backs off on rate limits without billing rejected attempts', async () => {
    const entries: Usage[] = [];
    const fetch = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'Retry-After': '.01' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'completed', usage: { input_tokens: 10, output_tokens: 10 },
        output: [{ content: [{ type: 'output_text', text: '{"message":"done"}' }] }] })));
    vi.stubGlobal('fetch', fetch);
    const client = new OpenAIClient('test-key', defaults, () => 0, u => entries.push(u));
    expect(await client.request('test', schema, '', '')).toEqual({ message: 'done' });
    expect(fetch).toHaveBeenCalledTimes(2); expect(entries).toHaveLength(1); expect(entries[0].estimated).toBeUndefined();
  });
  it('cancels a rate-limit wait without charging for a request never sent', async () => {
    const entries: Usage[] = [], controller = new AbortController();
    const fetch = vi.fn(async () => new Response('{}', { status: 429, headers: { 'Retry-After': '5' } }));
    vi.stubGlobal('fetch', fetch);
    const client = new OpenAIClient('test-key', defaults, () => 0, u => entries.push(u));
    const result = client.request('test', schema, '', '', [], false, controller.signal);
    setTimeout(() => controller.abort(), 20);
    await expect(result).rejects.toHaveProperty('name', 'AbortError');
    expect(entries).toHaveLength(0); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('retains conservative metering if an accepted response cannot be read', async () => {
    const entries: Usage[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => new Response('invalid JSON')));
    const client = new OpenAIClient('test-key', defaults, () => 0, u => entries.push(u));
    await expect(client.request('test', schema, '', '')).rejects.toThrow();
    expect(entries).toHaveLength(1); expect(entries[0].estimated).toBe(true);
    expect(entries[0].cost).toBeGreaterThan(0);
  });
});
