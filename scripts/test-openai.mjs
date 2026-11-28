import fs from 'node:fs/promises';
import path from 'node:path';
const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error('OPENAI_API_KEY is not configured.');
await fs.mkdir('artifacts', { recursive: true });
const ledgerFile = 'artifacts/api-test-usage.json';
let ledger = JSON.parse(await fs.readFile(ledgerFile, 'utf8').catch(() => '[]'));
const used = () => ledger.reduce((n, u) => n + u.cost, 0);
const testLimit = Math.min(3, Number(process.env.VIDEOBOT_TEST_LIMIT || 0.5));
const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
const modelsResponse = await fetch('https://api.openai.com/v1/models', { headers });
if (!modelsResponse.ok) throw new Error('Model access check failed: HTTP ' + modelsResponse.status);
const ids = (await modelsResponse.json()).data.map(m => m.id);
const preferred = ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-5.4-mini', 'gpt-4.1-mini', 'gpt-4.1'];
console.log('Available test candidates:', preferred.filter(m => ids.includes(m)).join(', '));
const vision = process.env.VIDEOBOT_TEST_MODEL || preferred.find(m => ids.includes(m));
if (!vision) throw new Error('No known test model available. No paid requests made.');
const rates = { 'gpt-6-luna': [0.1, 0.5], 'gpt-6.2-sol': [2, 10], 'gpt-5.4-mini': [0.75, 4.5], 'gpt-4.1-mini': [0.4, 1.6], 'gpt-4.1': [2, 8] };
const price = rates[vision];
if (!price) throw new Error('No verified rate configured. No paid request made.');
const reserve = 0.1;
if (used() + reserve > testLimit) throw new Error('Local live-test spending guard reached.');
const names = (await fs.readdir('namib')).filter(n => /\.jpe?g$/i.test(n)).sort();
const name = names[Math.floor(names.length / 3)];
const bytes = await fs.readFile(path.join('namib', name));
const response = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers,
  body: JSON.stringify({ model: vision, store: false, max_output_tokens: 1000,
    input: [{ role: 'user', content: [{ type: 'input_text', text: 'Describe this trip photo briefly for a travel film. Do not identify people or guess exact locations. Return JSON with summary string and mood string.' },
      { type: 'input_image', image_url: 'data:image/jpeg;base64,' + bytes.toString('base64'), detail: 'low' }] }],
    text: { format: { type: 'json_schema', name: 'photo_test', strict: true,
      schema: { type: 'object', properties: { summary: { type: 'string' }, mood: { type: 'string' } },
        required: ['summary', 'mood'], additionalProperties: false } } } }),
});
if (!response.ok) throw new Error('Live image test failed: HTTP ' + response.status + '. No credentials logged.');
const data = await response.json();
const input = data.usage?.input_tokens || 0, output = data.usage?.output_tokens || 0;
const cost = (input * price[0] + output * price[1]) / 1e6;
ledger.push({ at: new Date().toISOString(), model: vision, input, output, cost, purpose: 'Single Namibia photo structured vision smoke test' });
await fs.writeFile(ledgerFile, JSON.stringify(ledger, null, 2));
const result = data.output.flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('');
console.log(JSON.stringify({ model: vision, status: data.status, result: result ? JSON.parse(result) : null,
  inputTokens: input, outputTokens: output, costUSD: cost, cumulativeTestUSD: used() }, null, 2));
