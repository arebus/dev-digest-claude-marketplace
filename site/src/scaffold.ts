export interface ScaffoldInput {
  name: string; description: string; version: string; author: string; license: string;
  category: string; keywords: string; includeSkill: boolean; skillName: string; skillDescription: string; skillBody: string;
}

export const EMPTY: ScaffoldInput = {
  name: '', description: '', version: '0.1.0', author: '', license: 'MIT', category: 'productivity', keywords: '',
  includeSkill: true, skillName: '', skillDescription: '', skillBody: '',
};

export type ErrorCode =
  | 'nameRequired' | 'nameFormat' | 'nameReserved' | 'nameTaken' | 'descRequired' | 'versionFormat'
  | 'skillNameFormat' | 'skillDescRequired';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/** Mirrors the marketplace rules from the README (kebab-case; no claude-/anthropic- prefix). */
export function validate(i: ScaffoldInput, existing: string[]): Partial<Record<keyof ScaffoldInput, ErrorCode>> {
  const e: Partial<Record<keyof ScaffoldInput, ErrorCode>> = {};
  if (!i.name) e.name = 'nameRequired';
  else if (!KEBAB.test(i.name)) e.name = 'nameFormat';
  else if (/^(claude|anthropic)-/.test(i.name)) e.name = 'nameReserved';
  else if (existing.includes(i.name)) e.name = 'nameTaken';
  if (!i.description.trim()) e.description = 'descRequired';
  if (!SEMVER.test(i.version)) e.version = 'versionFormat';
  if (i.includeSkill) {
    if (!KEBAB.test(i.skillName)) e.skillName = 'skillNameFormat';
    if (!i.skillDescription.trim()) e.skillDescription = 'skillDescRequired';
  }
  return e;
}

export interface GeneratedFile { path: string; content: string }

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n';
const keywords = (s: string) => s.split(',').map((k) => k.trim()).filter(Boolean);

export function buildFiles(i: ScaffoldInput): GeneratedFile[] {
  const base = `plugins/${i.name}`;
  const files: GeneratedFile[] = [{
    path: `${base}/.claude-plugin/plugin.json`,
    content: json({
      name: i.name, version: i.version, description: i.description.trim(),
      author: { name: i.author.trim() || 'unknown' }, license: i.license.trim() || 'MIT',
      ...(keywords(i.keywords).length ? { keywords: keywords(i.keywords) } : {}),
    }),
  }];
  if (i.includeSkill) {
    const body = i.skillBody.trim() || `# ${i.skillName}\n\nDescribe what Claude should do when this skill applies.`;
    files.push({
      path: `${base}/skills/${i.skillName}/SKILL.md`,
      content: `---\nname: ${i.skillName}\ndescription: ${JSON.stringify(i.skillDescription.trim())}\n---\n\n${body}\n`,
    });
  }
  return files;
}

export function marketplaceEntry(i: ScaffoldInput) {
  return { name: i.name, source: `./plugins/${i.name}`, description: i.description.trim(), category: i.category };
}

export function issueUrl(repo: string, i: ScaffoldInput): string {
  const body = [
    `Plugin proposal: **${i.name}**`, '', '`marketplace.json` entry:', '```json', JSON.stringify(marketplaceEntry(i), null, 2), '```',
    ...buildFiles(i).flatMap((f) => ['', `\`${f.path}\``, '```', f.content.trimEnd(), '```']),
  ].join('\n');
  const q = new URLSearchParams({ title: `Plugin proposal: ${i.name}`, body: body.slice(0, 6000) });
  return `https://github.com/${repo}/issues/new?${q}`;
}

// --- minimal store-only zip (no dependency) ---------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function makeZip(files: GeneratedFile[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const DOS_DATE = 0x21; // 1980-01-01: keeps output deterministic

  for (const f of files) {
    const name = enc.encode(f.path);
    const data = enc.encode(f.content);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true); local.setUint16(10, 0, true); local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, data);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, DOS_DATE, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, x) => n + x.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, x) => n + x.length, 0));
  let p = 0;
  for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}
