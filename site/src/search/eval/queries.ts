/** Evaluation set: natural-language queries (uk + en) -> acceptable item ids (any one in the top 3 counts). */
export const QUERIES: [query: string, expected: string[]][] = [
  // uk
  ["мені треба скіл для рев'ю PR", ['review-kit:skill:code-review']],
  ['перевірити pull request', ['review-kit:agent:pr-reviewer', 'review-kit:skill:code-review']],
  ['запустити тести і показати помилки', ['test-kit:agent:test-runner']],
  ['агент для запуску тестів', ['test-kit:agent:test-runner']],
  ['згенерувати юніт тести', ['test-kit:skill:write-tests']],
  ['написати документацію', ['docs-kit:skill:write-docs']],
  ['оновити README', ['docs-kit:skill:write-docs']],
  ['changelog з історії git', ['docs-kit:command:changelog']],
  ['заблокувати секрети в комітах', ['security-kit:hook:block-secrets']],
  ['хук проти витоку ключів API', ['security-kit:hook:block-secrets']],
  ['перевірка вразливостей', ['security-kit:skill:security-audit']],
  ['повідомлення коміту зі змін', ['git-kit:command:commit']],
  ['видалити старі гілки', ['git-kit:skill:branch-cleanup']],
  ['розгорнути на продакшн', ['deploy-kit:command:deploy']],
  ['доступ до GitHub API', ['deploy-kit:mcp:github']],
  ['лінтер після збереження файлу', ['deploy-kit:hook:lint-on-save']],
  ['знайти причину падіння тесту', ['test-kit:skill:debug-failure']],
  ['рефакторинг коду', ['review-kit:skill:refactor']],
  // en
  ['I need a skill for reviewing pull requests', ['review-kit:skill:code-review']],
  ['agent that runs my tests', ['test-kit:agent:test-runner']],
  ['write unit tests', ['test-kit:skill:write-tests']],
  ['generate documentation from code', ['docs-kit:skill:write-docs']],
  ['changelog from git history', ['docs-kit:command:changelog']],
  ['block API keys from being committed', ['security-kit:hook:block-secrets']],
  ['audit dependencies for vulnerabilities', ['security-kit:skill:security-audit']],
  ['commit message generator', ['git-kit:command:commit']],
  ['clean up merged branches', ['git-kit:skill:branch-cleanup']],
  ['deploy to production', ['deploy-kit:command:deploy']],
  ['github mcp', ['deploy-kit:mcp:github']],
  ['run formatter after edits', ['deploy-kit:hook:lint-on-save']],
  ['debug failing test stack trace', ['test-kit:skill:debug-failure']],
  ['refactor for readability', ['review-kit:skill:refactor']],
];

export const recallAt = (k: number, ranked: string[][], expected: string[][]) =>
  ranked.filter((r, i) => r.slice(0, k).some((id) => expected[i].includes(id))).length / ranked.length;
