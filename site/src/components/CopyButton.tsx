import { useRef, useState } from 'react';
import { useI18n } from '../i18n';

export function CopyButton({ text, label, className = '' }: { text: string; label?: string; className?: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'ok' | 'manual'>('idle');
  const timer = useRef<number>(0);

  const done = (s: 'ok' | 'manual') => {
    setState(s);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 2000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      done('ok');
    } catch {
      // Clipboard API unavailable (insecure context, denied): select the text for manual copy.
      const code = (document.activeElement as HTMLElement)?.closest('[data-copy-root]')?.querySelector('code');
      if (code) {
        const r = document.createRange();
        r.selectNodeContents(code);
        const s = window.getSelection();
        s?.removeAllRanges();
        s?.addRange(r);
      }
      done('manual');
    }
  };

  return (
    <button type="button" className={`btn ${state === 'ok' ? 'btn-ok' : ''} ${className}`} onClick={copy}>
      {state === 'ok' ? t.copied : state === 'manual' ? t.copyManual : (label ?? t.copy)}
      <span className="sr-only" role="status" aria-live="polite">{state === 'ok' ? t.copied : ''}</span>
    </button>
  );
}

export function CommandRow({ command }: { command: string }) {
  return (
    <div className="cmd" data-copy-root>
      <code>{command}</code>
      <CopyButton text={command} />
    </div>
  );
}
