/** Heuristic security summary: what a plugin ships that can execute or reach the network. */

const SHELL_RE = /\b(bash|sh|zsh|curl|wget|rm|npx|node|python3?|eval)\b/i;
const NET_RE = /\b(curl|wget|fetch|http|https)\b/i;
const WRITE_RE = /\b(Write|Edit|MultiEdit|NotebookEdit|rm|mv|cp|tee)\b/;

export function normalizeHooks(json) {
  const out = [];
  const hooks = json?.hooks ?? {};
  for (const [event, groups] of Object.entries(hooks)) {
    for (const g of Array.isArray(groups) ? groups : []) {
      for (const h of g.hooks ?? []) {
        out.push({
          event,
          matcher: g.matcher ?? '*',
          type: h.type ?? 'command',
          command: h.command ?? h.prompt ?? '',
        });
      }
    }
  }
  return out;
}

export function normalizeMcp(json) {
  const servers = json?.mcpServers ?? json ?? {};
  return Object.entries(servers)
    .filter(([, v]) => v && typeof v === 'object')
    .map(([name, v]) => {
      const transport = v.type ?? (v.url ? 'http' : 'stdio');
      const command_or_url = v.url ?? [v.command, ...(v.args ?? [])].filter(Boolean).join(' ');
      return { name, transport, command_or_url };
    });
}

export function buildSecurity({ hooks, mcp_servers, allowed_tools }) {
  const flags = new Set();
  const cmds = hooks.map((h) => h.command).join('\n');
  if (hooks.some((h) => h.type === 'command') && (SHELL_RE.test(cmds) || cmds)) flags.add('runs_shell');
  if (allowed_tools.includes('Bash')) flags.add('runs_shell');
  if (mcp_servers.length) flags.add('network');
  if (NET_RE.test(cmds) || mcp_servers.some((s) => s.transport !== 'stdio')) flags.add('network');
  if (allowed_tools.some((t) => WRITE_RE.test(t)) || WRITE_RE.test(cmds)) flags.add('writes_files');
  return { hooks, mcp_servers, allowed_tools, flags: [...flags].sort() };
}
