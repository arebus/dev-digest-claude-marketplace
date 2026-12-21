// Build-time embeddings for the semantic search layer. The browser embeds the query with the
// same model (site/src/search/worker.ts), so MODEL and the "passage:"/"query:" prefixes must match.
export const MODEL = 'Xenova/multilingual-e5-small';

/** One entry per searchable item; ids match site/src/search/engine.ts buildItems(). */
export function embeddingTexts(catalog) {
  const plugins = catalog.plugins.map((p) => ({
    id: `plugin:${p.id}`,
    text: `passage: ${p.name}. ${p.description}. ${[...p.keywords, p.category].join(', ')}`,
  }));
  const artifacts = catalog.artifacts.map((a) => ({
    id: a.id,
    text: `passage: ${a.name}. ${a.description}. ${a.tags.join(', ')}`,
  }));
  return [...plugins, ...artifacts];
}

export async function buildEmbeddings(catalog) {
  const items = embeddingTexts(catalog);
  if (!items.length) return { meta: { model: MODEL, dim: 0, ids: [] }, bin: new Uint8Array(0) };
  const { pipeline } = await import('@huggingface/transformers');
  const extractor = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
  const out = await extractor(items.map((i) => i.text), { pooling: 'mean', normalize: true });
  const [n, dim] = out.dims;
  const data = Float32Array.from(out.data);
  return {
    meta: { model: MODEL, dim, ids: items.map((i) => i.id) },
    bin: new Uint8Array(data.buffer, 0, n * dim * 4),
  };
}
