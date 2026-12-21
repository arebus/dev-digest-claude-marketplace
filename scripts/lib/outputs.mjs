const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

export function buildFeed(catalog, siteUrl) {
  const m = catalog.marketplace;
  const updated = catalog.changelog[0]?.date ?? catalog.generated_at;
  const entries = catalog.changelog
    .map(
      (c) => `  <entry>
    <id>tag:${esc(m.name)},${esc(c.plugin)}:${esc(c.version)}</id>
    <title>${esc(c.plugin)} ${esc(c.version)}</title>
    <updated>${esc(c.date)}</updated>
    <link href="${esc(siteUrl)}#/plugin/${esc(c.plugin)}"/>
    <summary>${esc(c.summary)}</summary>
  </entry>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${esc(siteUrl)}</id>
  <title>${esc(m.name)}: releases</title>
  <updated>${esc(updated)}</updated>
  <link href="${esc(siteUrl)}"/>
  <link rel="self" href="${esc(siteUrl)}feed.xml"/>
${entries}
</feed>
`;
}

export function buildLlmsTxt(catalog, siteUrl) {
  const m = catalog.marketplace;
  const lines = [`# ${m.name}`, '', `> ${m.description}`, '', `Install: \`${m.add_command}\``, '', `Full machine-readable catalog: ${siteUrl}catalog.json`, '', '## Plugins', ''];
  for (const p of catalog.plugins) {
    lines.push(`- **${p.name}** v${p.version ?? '?'}: ${p.description} (\`${p.install_command}\`)`);
    for (const id of p.artifact_ids) {
      const a = catalog.artifacts.find((x) => x.id === id);
      lines.push(`  - ${a.type} \`${a.name}\`: ${a.description}`);
    }
  }
  return lines.join('\n') + '\n';
}
