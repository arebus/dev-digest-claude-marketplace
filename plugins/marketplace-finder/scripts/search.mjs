#!/usr/bin/env node
// Keyword search over the published catalog.json. Zero dependencies (plugins are copied to a cache on install).
const DEFAULT_URL = 'https://arebus.github.io/dev-digest-claude-marketplace/catalog.json';

const STOP = new Set('a an the for to of and or with that this i me my need want find show some any is are мені треба потрібен потрібна потрібно хочу для що це як або та і й з на по в у до про'.split(' '));
const TYPES = new Set(['plugin', 'skill', 'agent', 'command', 'hook', 'mcp']);

export const tokens = (s) =>
  String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t && !STOP.has(t));

/** Weighted prefix match: name > tags > description > plugin. */
export function search(catalog, query, { type, limit = 5 } = {}) {
  const terms = tokens(query);
  const plugins = new Map(catalog.plugins.map((p) => [p.id, p]));
  const items = [
    ...catalog.plugins.map((p) => ({ type: 'plugin', name: p.name, plugin: p.name, description: p.description, tags: [...(p.keywords ?? []), p.category ?? ''] })),
    ...catalog.artifacts.map((a) => ({ type: a.type, name: a.name, plugin: a.plugin, description: a.description, tags: a.tags ?? [] })),
  ];
  const hit = (field, t) => tokens(field).some((w) => w === t || (t.length >= 3 && w.startsWith(t)));
  return items
    .filter((i) => !type || i.type === type)
    .map((i) => {
      let score = 0;
      for (const t of terms) {
        if (hit(i.name, t)) score += 4;
        if (i.tags.some((g) => hit(g, t))) score += 3;
        if (hit(i.description, t)) score += 2;
        if (hit(i.plugin, t)) score += 1;
      }
      return { ...i, score };
    })
    .filter((i) => i.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ score, tags, ...i }) => ({ ...i, score, install_command: plugins.get(i.plugin)?.install_command ?? null }));
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args.splice(i, 2)[1] : undefined;
  };
  const type = flag('--type');
  const limit = Number(flag('--limit') ?? 5);
  const query = args.join(' ').trim();
  if (!query) throw new Error('usage: search.mjs "<keywords>" [--type skill|agent|command|hook|mcp|plugin] [--limit N]');
  if (type && !TYPES.has(type)) throw new Error(`unknown --type "${type}"`);

  const url = process.env.MARKETPLACE_CATALOG_URL ?? DEFAULT_URL;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`could not download catalog (${res.status}) from ${url}`);
  const catalog = await res.json();
  console.log(JSON.stringify({ marketplace: catalog.marketplace.name, query, results: search(catalog, query, { type, limit }) }, null, 2));
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`search: ${e.message}`);
    process.exit(1);
  });
}
