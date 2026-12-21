import { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import type { Catalog } from '../types';
import { CopyButton } from '../components/CopyButton';
import { EMPTY, buildFiles, issueUrl, makeZip, marketplaceEntry, validate, type ScaffoldInput } from '../scaffold';

const CATEGORIES = ['productivity', 'testing', 'documentation', 'security', 'devops', 'other'];

export function ScaffoldPage({ catalog }: { catalog: Catalog }) {
  const { t } = useI18n();
  const s = t.scaffold;
  const [input, setInput] = useState<ScaffoldInput>(EMPTY);
  const [touched, setTouched] = useState<Set<string>>(new Set()); // per-field, so one blur doesn't flag the whole form
  const [submitted, setSubmitted] = useState(false);
  const errors = useMemo(() => validate(input, catalog.plugins.map((p) => p.id)), [input, catalog]);
  const valid = Object.keys(errors).length === 0;
  const files = useMemo(() => (valid ? buildFiles(input) : []), [valid, input]);
  const entry = useMemo(() => (valid ? JSON.stringify(marketplaceEntry(input), null, 2) : ''), [valid, input]);

  const set = <K extends keyof ScaffoldInput>(k: K, v: ScaffoldInput[K]) => setInput((p) => ({ ...p, [k]: v }));
  const err = (k: keyof ScaffoldInput) => ((submitted || touched.has(k)) && errors[k] ? s.errors[errors[k]!] : null);

  // Plain render function, not a component: a component defined here would remount (and lose focus) on every keystroke.
  const field = (k: keyof ScaffoldInput, label: string, area?: boolean) => (
    <div className="field" key={k}>
      <label htmlFor={`f-${k}`}>{label}</label>
      {area ? (
        <textarea id={`f-${k}`} rows={5} value={input[k] as string} onChange={(e) => set(k, e.target.value as never)} />
      ) : (
        <input id={`f-${k}`} value={input[k] as string} aria-invalid={!!err(k)} aria-describedby={err(k) ? `e-${k}` : undefined}
          onChange={(e) => set(k, e.target.value as never)} onBlur={() => setTouched((p) => new Set(p).add(k))} />
      )}
      {err(k) && <p id={`e-${k}`} className="field-error" role="alert">{err(k)}</p>}
    </div>
  );

  const download = () => {
    const blob = new Blob([makeZip(files) as BlobPart], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: `${input.name}.zip` }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <article className="page">
      <a href="#/" className="small">{t.back}</a>
      <h1>{s.title}</h1>
      <p className="muted">{s.intro}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); setSubmitted(true); }} noValidate>
        {field("name", s.name)}
        {field("description", s.description)}
        <div className="row">
          {field("version", s.version)}
          {field("author", s.author)}
          {field("license", s.license)}
          <div className="field">
            <label htmlFor="f-category">{s.category}</label>
            <select id="f-category" value={input.category} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        {field("keywords", s.keywords)}
        <label className="check">
          <input type="checkbox" checked={input.includeSkill} onChange={(e) => set('includeSkill', e.target.checked)} />
          {s.includeSkill}
        </label>
        {input.includeSkill && (
          <>
            {field("skillName", s.skillName)}
            {field("skillDescription", s.skillDescription)}
            {field("skillBody", s.skillBody, true)}
          </>
        )}
        <p><button type="submit" className="btn">{submitted && valid ? '✓' : s.validate}</button></p>
      </form>

      {valid && (
        <section aria-live="polite">
          <h2>{s.files}</h2>
          {files.map((f) => (
            <div key={f.path}>
              <p className="row"><code>{f.path}</code><CopyButton text={f.content} /></p>
              <pre className="code"><code>{f.content}</code></pre>
            </div>
          ))}
          <h3>{s.entry}</h3>
          <pre className="code" data-copy-root><code>{entry}</code></pre>
          <p className="row">
            <CopyButton text={entry} />
            <button className="btn" onClick={download}>{s.zip}</button>
            <a className="btn" href={issueUrl(catalog.marketplace.repo, input)} target="_blank" rel="noopener noreferrer">{s.issue}</a>
          </p>
          <p className="muted small">{s.steps}</p>
        </section>
      )}
    </article>
  );
}
