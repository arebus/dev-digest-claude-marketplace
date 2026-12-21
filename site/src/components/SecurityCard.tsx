import { useI18n } from '../i18n';
import type { Security } from '../types';

export function FlagBadges({ flags }: { flags: string[] }) {
  const { t } = useI18n();
  return (
    <>
      {flags.map((f) => (
        <span key={f} className="badge badge-warn" title={t.securityDisclaimer}>{t.flags[f] ?? f}</span>
      ))}
    </>
  );
}

export function SecurityCard({ sec }: { sec: Security }) {
  const { t } = useI18n();
  const empty = !sec.hooks.length && !sec.mcp_servers.length && !sec.allowed_tools.length;
  return (
    <section className="panel" aria-labelledby="sec-title">
      <h2 id="sec-title">{t.security}</h2>
      <p className="muted small">{t.securityDisclaimer}</p>
      {sec.flags.length > 0 && <p><FlagBadges flags={sec.flags} /></p>}
      {empty && <p className="muted">{t.secNone}</p>}
      {sec.hooks.length > 0 && (
        <>
          <h3>{t.secHooks}</h3>
          <ul className="plain">
            {sec.hooks.map((h, i) => (
              <li key={i}><b>{h.event}</b> <span className="muted">({h.matcher})</span> <code>{h.command}</code></li>
            ))}
          </ul>
        </>
      )}
      {sec.mcp_servers.length > 0 && (
        <>
          <h3>{t.secMcp}</h3>
          <ul className="plain">
            {sec.mcp_servers.map((s) => (
              <li key={s.name}><b>{s.name}</b> <span className="muted">({s.transport})</span> <code>{s.command_or_url}</code></li>
            ))}
          </ul>
        </>
      )}
      {sec.allowed_tools.length > 0 && (
        <>
          <h3>{t.secTools}</h3>
          <p>{sec.allowed_tools.map((x) => <code key={x} className="tag">{x}</code>)}</p>
        </>
      )}
    </section>
  );
}
