import type { ItemType } from '../types';

const STOP = new Set(
  `a an the for to of and or with that this i me my need want looking find show give some any is are
   мені мені треба потрібен потрібна потрібно потрібні хочу хочеться шукаю знайди знайти покажи який яка яке які для
   щоб що це як або та і й з із на по в у до про є можна би бажано десь якийсь якась`.split(/\s+/),
);

const TYPE_WORDS: Record<string, ItemType> = {
  skill: 'skill', skills: 'skill', скіл: 'skill', скіли: 'skill', скілл: 'skill', скілу: 'skill', навичка: 'skill', навичку: 'skill',
  agent: 'agent', agents: 'agent', агент: 'agent', агенти: 'agent', агента: 'agent', субагент: 'agent',
  command: 'command', commands: 'command', команда: 'command', команди: 'command', команду: 'command',
  hook: 'hook', hooks: 'hook', хук: 'hook', хуки: 'hook', хука: 'hook',
  mcp: 'mcp',
  plugin: 'plugin', plugins: 'plugin', плагін: 'plugin', плагіни: 'plugin', плагіна: 'plugin',
};

/** uk -> en (and a few en aliases). Expanding a term adds its synonyms to the query. */
const SYNONYMS: Record<string, string[]> = {
  рев: ['review'], "рев'ю": ['review'], ревю: ['review'], огляд: ['review'], перевірка: ['review', 'check'], перевірити: ['review', 'check'],
  тест: ['test', 'tests'], тести: ['test', 'tests'], тестування: ['test', 'testing'], тестів: ['test', 'tests'],
  коміт: ['commit'], коміти: ['commit'], комміт: ['commit'],
  документація: ['docs', 'documentation'], документацію: ['docs', 'documentation'], доки: ['docs'],
  помилка: ['bug', 'error'], помилки: ['bug', 'error'], баг: ['bug'], баги: ['bug'],
  безпека: ['security'], безпеки: ['security'], вразливості: ['security', 'vulnerability'],
  рефакторинг: ['refactor'], код: ['code'], коду: ['code'], гілка: ['branch', 'git'], гілки: ['branch', 'git'],
  деплой: ['deploy'], розгортання: ['deploy'], база: ['database', 'db'], бази: ['database', 'db'],
  пул: ['pull'], pr: ['pull', 'request', 'review'], мердж: ['merge'], злиття: ['merge'],
  логи: ['logs'], налагодження: ['debug'], дебаг: ['debug'], продуктивність: ['performance'],
  тип: ['type'], типи: ['types'], лінт: ['lint'], стиль: ['style'], форматування: ['format'],
  review: ['review'], tests: ['test'], docs: ['documentation'],
  запустити: ['run'], запуск: ['run'], запускати: ['run'], виконати: ['run', 'execute'],
  помилок: ['error', 'failure'], збій: ['failure'], падіння: ['failing', 'failure'], впав: ['failing'],
  секрет: ['secret', 'secrets'], секрети: ['secrets'], ключ: ['key', 'keys'], ключі: ['keys'], токен: ['token'],
  вразливість: ['vulnerabilities', 'security'], аудит: ['audit'],
  видалити: ['delete', 'remove', 'clean'], прибрати: ['clean', 'remove'], старі: ['old', 'merged'],
  розгорнути: ['deploy'], продакшн: ['production', 'deploy'], прод: ['production'], стейджинг: ['staging'],
  лінтер: ['lint', 'linter'], збереження: ['save'], файл: ['file'], файлу: ['file'],
  причина: ['cause', 'root', 'debug'], причину: ['cause', 'root', 'debug'], знайти: ['find'],
  повідомлення: ['message'], зміни: ['changes'], змін: ['changes', 'staged'], згенерувати: ['generate'], написати: ['write'],
  юніт: ['unit'], історія: ['history'], історії: ['history'],
};

const UK_ENDINGS = ['ами', 'ями', 'ові', 'еві', 'ого', 'ому', 'ими', 'іть', 'ити', 'ати', 'ів', 'їв', 'ях', 'ах', 'ою', 'ею', 'ій', 'их', 'ий', 'им', 'ій', 'ям', 'ам', 'ся', 'а', 'я', 'у', 'ю', 'и', 'і', 'е', 'є', 'о', 'ь'];
const EN_ENDINGS = ['ing', 'ed', 'es', 's'];

/** Light suffix stripping for uk/en. Used on both indexed and query terms. */
export function stem(term: string): string {
  const t = term.toLowerCase();
  if (t.length < 5) return t;
  const list = /[а-яіїєґ]/.test(t) ? UK_ENDINGS : EN_ENDINGS;
  for (const e of list) {
    if (t.endsWith(e) && t.length - e.length >= 3) return t.slice(0, -e.length);
  }
  return t;
}

// Look synonyms up by stem so inflected forms (коміту/коміти/коміт) hit the same entry.
const SYNONYMS_BY_STEM = new Map<string, string[]>();
for (const [k, v] of Object.entries(SYNONYMS)) {
  const key = stem(k);
  SYNONYMS_BY_STEM.set(key, [...new Set([...(SYNONYMS_BY_STEM.get(key) ?? []), ...v])]);
}

export interface ParsedQuery {
  terms: string[];        // text terms after stop-word removal, before synonym expansion
  expanded: string[];     // terms + synonyms
  type: ItemType | null;  // inferred type filter
}

export function parseQuery(raw: string): ParsedQuery {
  const tokens = raw
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’`ʼ]/g, "'")
    .split(/[^\p{L}\p{N}']+/u)
    .map((t) => t.replace(/^'+|'+$/g, ''))
    .filter(Boolean);

  let type: ItemType | null = null;
  const terms: string[] = [];
  for (const tok of tokens) {
    if (TYPE_WORDS[tok] && !type) { type = TYPE_WORDS[tok]; continue; }
    if (STOP.has(tok)) continue;
    terms.push(tok);
  }
  const expanded = new Set<string>(terms);
  for (const t of terms) for (const s of SYNONYMS_BY_STEM.get(stem(t)) ?? []) expanded.add(s);
  return { terms, expanded: [...expanded], type };
}
