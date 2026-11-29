import { test, expect } from '@playwright/test';
test('expanded music browsing, decoding and explicit selection', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await expect(page.getByRole('heading', { name: 'A film that feels like you.' })).toBeVisible();
  await page.getByRole('button', { name: 'Music Find your rhythm' }).click();
  await expect(page.locator('.music-card')).toHaveCount(19);
  await page.getByLabel('Music genre', { exact: true }).selectOption('house');
  await expect(page.locator('.music-card')).toHaveCount(1);
  await expect(page.locator('.music-card h3')).toHaveText('Tropical Wanderlust');
  await page.getByLabel('Music type', { exact: true }).selectOption('singing');
  await expect(page.getByText('No tracks match these filters. Try a broader selection.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear music filters' }).click();
  await page.getByLabel('Music type', { exact: true }).selectOption('singing');
  await expect(page.locator('.music-card h3')).toHaveText('Velvet Evening');
  await page.getByRole('button', { name: 'Use this track', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Selected soundtrack' })).toBeVisible();
  await page.locator('.track-details summary').click();
  await expect(page.getByText('Vocals: singing', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear music filters' }).click();
  await expect(page.locator('.music-card.selected h3')).toHaveText('Velvet Evening');
  await page.locator('.workspace').evaluate(el => el.scrollTo(0, 0));
  await page.screenshot({ path: 'artifacts/interface-music-library.png', fullPage: false });
  const decoded = await page.evaluate(async () => {
    const tracks = await (await fetch('/music/catalog.json')).json();
    const results = [];
    for (const track of tracks) {
      const duration = await new Promise<number>((resolve, reject) => {
        const audio = new Audio(); audio.preload = 'metadata';
        const timer = setTimeout(() => reject(new Error(track.id + ': metadata timeout')), 15000);
        audio.onloadedmetadata = () => { clearTimeout(timer); const duration = audio.duration; audio.removeAttribute('src'); audio.load(); resolve(duration); };
        audio.onerror = () => { clearTimeout(timer); reject(new Error(track.id + ': audio decode failed')); };
        audio.src = '/music/' + track.file;
      });
      results.push({ id: track.id, delta: Math.abs(duration - track.duration) });
    }
    return results;
  });
  expect(decoded).toHaveLength(19);
  expect(decoded.every(t => t.delta < .2)).toBe(true);
  expect(errors).toEqual([]);
});

test('generic example is editable and repeated recommendations offer different songs', async ({ page }) => {
  await page.goto('/');
  const brief = page.getByLabel('Creative brief', { exact: true });
  await expect(brief).toHaveValue(/A warm, adventurous film about our trip/);
  await brief.press('End'); await brief.press('ControlOrMeta+End'); await brief.pressSequentially(' Focus on our family.');
  await expect(brief).toHaveValue(/our trip/);
  await expect(brief).toHaveValue(/Focus on our family/);
  await brief.fill(''); await page.getByRole('button', { name: 'Use an editable example' }).click();
  await expect(brief).toHaveValue(/our trip/);
  await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await expect(page.getByRole('heading', { name: 'A film that feels like you.' })).toBeVisible();
  await page.getByRole('button', { name: 'Music Find your rhythm' }).click();
  await expect(page.getByText('Owner-cleared', { exact: true })).toHaveCount(0);
  const selected = new Set([await page.locator('.music-card.selected h3').textContent()]);
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Choose for me', exact: true }).click();
    const title = await page.locator('.music-card.selected h3').textContent();
    expect(selected.has(title)).toBe(false); selected.add(title);
  }
});
