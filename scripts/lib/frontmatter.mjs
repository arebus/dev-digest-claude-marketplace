import { parse } from 'yaml';

/** Split `---` frontmatter from a markdown file. Throws with file:line context on bad YAML. */
export function parseFrontmatter(text, file = '<input>') {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { data: {}, body: src };
  let data;
  try {
    data = parse(m[1]) ?? {};
  } catch (e) {
    const line = e.linePos?.[0]?.line ?? 1;
    throw new Error(`${file}:${line + 1}: invalid frontmatter: ${e.message.split('\n')[0]}`);
  }
  if (typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`${file}:2: frontmatter must be a mapping`);
  }
  return { data, body: src.slice(m[0].length) };
}

/** Accept "A, B", "A B" or ["A","B"] and return a string array. */
export function toList(v) {
  if (!v) return [];
  if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
  return String(v).split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
}
