import { describe, it, expect } from 'vitest';
import { EMPTY, buildFiles, crc32, issueUrl, makeZip, marketplaceEntry, validate, type ScaffoldInput } from './scaffold';

const ok: ScaffoldInput = { ...EMPTY, name: 'my-plugin', description: 'Does things', skillName: 'do-things', skillDescription: 'Use when doing things', keywords: 'a, b' };

describe('validate', () => {
  it('accepts a valid input', () => expect(validate(ok, [])).toEqual({}));
  it('rejects bad names', () => {
    expect(validate({ ...ok, name: '' }, []).name).toBe('nameRequired');
    expect(validate({ ...ok, name: 'My Plugin' }, []).name).toBe('nameFormat');
    expect(validate({ ...ok, name: 'claude-tools' }, []).name).toBe('nameReserved');
    expect(validate({ ...ok, name: 'anthropic-x' }, []).name).toBe('nameReserved');
    expect(validate(ok, ['my-plugin']).name).toBe('nameTaken');
  });
  it('checks version and skill fields only when the skill is included', () => {
    expect(validate({ ...ok, version: '1' }, []).version).toBe('versionFormat');
    expect(validate({ ...ok, skillName: 'Bad', skillDescription: '' }, [])).toMatchObject({ skillName: 'skillNameFormat', skillDescription: 'skillDescRequired' });
    expect(validate({ ...ok, includeSkill: false, skillName: '' }, [])).toEqual({});
  });
});

describe('buildFiles', () => {
  it('produces valid plugin.json and SKILL.md frontmatter', () => {
    const [pj, skill] = buildFiles(ok);
    expect(pj.path).toBe('plugins/my-plugin/.claude-plugin/plugin.json');
    expect(JSON.parse(pj.content)).toMatchObject({ name: 'my-plugin', version: '0.1.0', keywords: ['a', 'b'] });
    expect(skill.path).toBe('plugins/my-plugin/skills/do-things/SKILL.md');
    expect(skill.content).toMatch(/^---\nname: do-things\ndescription: "Use when doing things"\n---\n/);
  });
  it('quotes descriptions that contain YAML-special characters', () => {
    const [, skill] = buildFiles({ ...ok, skillDescription: 'Use: when "x" # y' });
    expect(skill.content).toContain('description: "Use: when \\"x\\" # y"');
  });
  it('builds the marketplace entry and an issue link', () => {
    expect(marketplaceEntry(ok)).toEqual({ name: 'my-plugin', source: './plugins/my-plugin', description: 'Does things', category: 'productivity' });
    expect(issueUrl('o/r', ok)).toMatch(/^https:\/\/github\.com\/o\/r\/issues\/new\?title=Plugin\+proposal/);
  });
});

describe('zip', () => {
  it('computes the standard CRC-32', () => expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686));
  it('writes local headers, central directory and end record', () => {
    const files = buildFiles(ok);
    const z = makeZip(files);
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint32(z.length - 22, true)).toBe(0x06054b50);
    expect(v.getUint16(z.length - 22 + 10, true)).toBe(files.length);
  });
});
