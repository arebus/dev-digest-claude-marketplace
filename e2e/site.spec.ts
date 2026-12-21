import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test.describe('catalog site', () => {
  test('dark theme by default, no flash', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('theme toggle persists across reloads', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /theme|тема/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('language toggle switches UI text', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lang', 'en'));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'How to install the marketplace' })).toBeVisible();
    await page.getByRole('button', { name: /language|мова/i }).click();
    await expect(page.getByRole('heading', { name: 'Як встановити маркетплейс' })).toBeVisible();
  });

  test('copy button puts the marketplace add command on the clipboard', async ({ page, request }) => {
    const { marketplace } = await (await request.get('/catalog.json')).json();
    await page.goto('/');
    await page.locator('.install .cmd').first().getByRole('button').click();
    await expect(page.locator('.install .cmd').first().getByRole('button')).toContainText(/copied|скопійовано/i);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(marketplace.add_command);
    expect(marketplace.add_command).toMatch(/^\/plugin marketplace add /);
  });

  test('Ukrainian natural-language query finds the review skill', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('searchbox').fill("Мені треба скіл для рев'ю PR");
    const cards = page.locator('article.card');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('code-review');
    await expect(page).toHaveURL(/q=/);
  });

  test('English query with type word filters by type', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('searchbox').fill('I need an agent for tests');
    const cards = page.locator('article.card');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('test-runner');
  });

  test('search state is restored from the URL', async ({ page }) => {
    await page.goto('/#/?q=commit');
    await expect(page.getByRole('searchbox')).toHaveValue('commit');
    await expect(page.locator('article.card').first()).toBeVisible();
  });

  test('card opens the artifact page with the security overview on its plugin', async ({ page }) => {
    await page.goto('/#/?q=code-review');
    await page.locator('article.card h3 a').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('code-review');
    await page.getByRole('link', { name: 'review-kit' }).first().click();
    await expect(page.getByRole('heading', { name: /security overview|огляд безпеки/i })).toBeVisible();
    await expect(page.getByText('PreToolUse', { exact: true })).toBeVisible();
  });

  test('bundle builder generates valid settings.json', async ({ page }) => {
    await page.goto('/#/?q=code-review');
    await page.locator('article.card').first().getByRole('checkbox').check();
    await page.getByRole('link', { name: /bundle|набір/i }).click();
    const json = await page.locator('pre.code code').first().innerText();
    const parsed = JSON.parse(json);
    expect(Object.keys(parsed.enabledPlugins)).toEqual(['review-kit@fixture-marketplace']);
    expect(parsed.extraKnownMarketplaces['fixture-marketplace'].source.source).toBe('github');
  });

  test('catalog.json, feed.xml and llms.txt are published', async ({ request }) => {
    expect((await request.get('/catalog.json')).ok()).toBe(true);
    expect(await (await request.get('/feed.xml')).text()).toContain('<feed');
    expect(await (await request.get('/llms.txt')).text()).toContain('review-kit');
  });

  test('build output does not contain the indexer script', async ({ request }) => {
    expect((await request.get('/scripts/build-catalog.mjs')).headers()['content-type']).toContain('text/html'); // SPA fallback, not JS
  });

  test('scaffold generator validates input and produces a valid zip', async ({ page }, testInfo) => {
    await page.addInitScript(() => localStorage.setItem('lang', 'en'));
    await page.goto('/#/new');
    await page.getByLabel('Plugin name').fill('claude-bad');
    await page.getByLabel('Plugin name').blur();
    await expect(page.locator('#e-name')).toContainText('cannot start with claude-');
    await expect(page.locator('#e-description')).toHaveCount(0); // other fields are not flagged until touched
    await page.getByLabel('Plugin name').fill('my-plugin');
    await page.getByLabel('Description', { exact: true }).fill('Does things');
    await page.getByLabel('Skill name').fill('do-things');
    await page.getByLabel('When to use the skill (description)').fill('Use when doing things');
    await expect(page.getByText('plugins/my-plugin/skills/do-things/SKILL.md')).toBeVisible();

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download .zip' }).click()]);
    const zip = testInfo.outputPath('my-plugin.zip');
    await download.saveAs(zip);
    expect(execFileSync('unzip', ['-t', zip]).toString()).toContain('No errors detected');
    const pj = execFileSync('unzip', ['-p', zip, 'plugins/my-plugin/.claude-plugin/plugin.json']).toString();
    expect(JSON.parse(pj).name).toBe('my-plugin');
    expect(readFileSync(zip).length).toBeGreaterThan(100);
  });
});
