/// <reference lib="webworker" />
// Runs the embedding model off the main thread. Must match scripts/lib/embeddings.mjs (model + e5 prefixes).
import { pipeline } from '@huggingface/transformers';

const MODEL = 'Xenova/multilingual-e5-small';
let extractor: any = null;

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === 'init') {
    try {
      extractor = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
      self.postMessage({ type: 'ready' });
    } catch {
      self.postMessage({ type: 'error' });
    }
  } else if (msg.type === 'embed' && extractor) {
    try {
      const out = await extractor(`query: ${msg.text}`, { pooling: 'mean', normalize: true });
      self.postMessage({ type: 'vec', id: msg.id, vec: Float32Array.from(out.data) });
    } catch {
      self.postMessage({ type: 'error' });
    }
  }
};
