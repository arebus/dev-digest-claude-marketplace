#!/usr/bin/env node
// Build-time indexer: reads the marketplace and writes catalog.json,
// feed.xml, llms.txt (and, with --embeddings, embeddings.*) into site/public/. Runs in CI only; never published to Pages.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from './lib/catalog.mjs';
import { buildFeed, buildLlmsTxt } from './lib/outputs.mjs';
import { buildEmbeddings } from './lib/embeddings.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};

const root = resolve(opt('--root', join(here, '..')));
const out = resolve(opt('--out', join(root, 'site', 'public')));
const siteUrl = opt('--site-url', process.env.SITE_URL ?? 'https://arebus.github.io/dev-digest-claude-marketplace/').replace(/\/?$/, '/');

async function main() {
  const catalog = buildCatalog(root);
  mkdirSync(out, { recursive: true });
  const w = (f, s) => writeFileSync(join(out, f), typeof s === 'string' ? s : JSON.stringify(s));
  w('catalog.json', catalog);
  w('feed.xml', buildFeed(catalog, siteUrl));
  w('llms.txt', buildLlmsTxt(catalog, siteUrl));
  // Embeddings are opt-in: they download a model, so local dev and PR checks skip them
  // and the site falls back to lexical search.
  if (args.includes('--embeddings')) {
    const { meta, bin } = await buildEmbeddings(catalog);
    w('embeddings.meta.json', meta);
    writeFileSync(join(out, 'embeddings.bin'), bin);
    console.log(`embeddings: ${meta.ids.length} x ${meta.dim} (${meta.model})`);
  }
  console.log(`catalog: ${catalog.plugins.length} plugins, ${catalog.artifacts.length} artifacts -> ${out}`);
}

main().catch((e) => {
  console.error(`build-catalog: ${e.message}`);
  process.exit(1);
});
