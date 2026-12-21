import { useI18n } from '../i18n';
import type { Catalog } from '../types';
import { CommandRow } from './CopyButton';

export function InstallBlock({ catalog, plugin }: { catalog: Catalog; plugin?: string }) {
  const { t } = useI18n();
  const m = catalog.marketplace;
  return (
    <section className="install" aria-labelledby="install-title">
      <h2 id="install-title">{t.installTitle}</h2>
      <p className="muted">{t.installHint}</p>
      <CommandRow command={m.add_command} />
      <p className="muted">{t.installPlugin}</p>
      <CommandRow command={`/plugin install ${plugin ?? '<plugin>'}@${m.name}`} />
      <p className="muted small">
        {t.autoUpdate} <code>/plugin marketplace update {m.name}</code>
      </p>
    </section>
  );
}
