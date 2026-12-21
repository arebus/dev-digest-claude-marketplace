import { Fragment, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import type { Catalog, Item } from '../types';
import { href } from '../router';
import { useBundle } from '../bundle';
import { CopyButton } from './CopyButton';
import { FlagBadges } from './SecurityCard';

export function highlight(text: string, terms: string[]): ReactNode {
  const ts = terms.filter((x) => x.length >= 3).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!ts.length) return text;
  const re = new RegExp(`(${ts.join('|')})`, 'giu');
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>));
}

export function itemHref(item: Item) {
  return item.type === 'plugin' ? href(['plugin', item.plugin]) : href(['artifact', item.id]);
}

export function Card({ item, catalog, terms }: { item: Item; catalog: Catalog; terms: string[] }) {
  const { t } = useI18n();
  const bundle = useBundle();
  const inBundle = bundle.ids.includes(item.plugin);
  const install = `/plugin install ${item.plugin}@${catalog.marketplace.name}`;
  return (
    <article className="card">
      <header>
        <span className={`badge type-${item.type}`}>{t.types[item.type]}</span>
        <h3><a href={itemHref(item)}>{highlight(item.name, terms)}</a></h3>
      </header>
      {item.type !== 'plugin' && (
        <p className="muted small">
          <a href={href(['plugin', item.plugin])}>{item.plugin}</a>
        </p>
      )}
      <p className="desc">{highlight(item.description, terms)}</p>
      <p className="tags">
        {[...new Set(item.tags)].slice(0, 5).map((tag) => <span className="tag" key={tag}>{tag}</span>)}
        <FlagBadges flags={item.flags} />
      </p>
      <footer>
        <CopyButton text={install} label={t.copyInstall} />
        <label className="check">
          <input type="checkbox" checked={inBundle} onChange={() => bundle.toggle(item.plugin)} />
          {inBundle ? t.inBundle : t.addToBundle}
        </label>
      </footer>
    </article>
  );
}
