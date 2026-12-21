import type { Artifact, Catalog, Plugin } from '../../types';

type Row = [plugin: string, type: Artifact['type'], name: string, description: string, tags: string[]];

const PLUGINS: Record<string, { description: string; category: string; keywords: string[] }> = {
  'review-kit': { description: 'Code review and refactoring helpers', category: 'productivity', keywords: ['review', 'git'] },
  'test-kit': { description: 'Run, write and debug tests', category: 'testing', keywords: ['tests'] },
  'docs-kit': { description: 'Documentation and changelog tooling', category: 'documentation', keywords: ['docs'] },
  'security-kit': { description: 'Security guards and audits', category: 'security', keywords: ['security'] },
  'git-kit': { description: 'Git workflow helpers', category: 'productivity', keywords: ['git', 'commit'] },
  'deploy-kit': { description: 'Deployment and CI helpers', category: 'devops', keywords: ['deploy', 'ci'] },
};

const ROWS: Row[] = [
  ['review-kit', 'skill', 'code-review', 'Review a pull request or diff for bugs, style and missing tests', ['review']],
  ['review-kit', 'agent', 'pr-reviewer', 'Reviews pull requests and leaves inline comments', ['review']],
  ['review-kit', 'skill', 'refactor', 'Refactor code to improve readability without changing behavior', ['refactor']],
  ['test-kit', 'agent', 'test-runner', "Runs the project's test suite and summarizes failures", ['tests']],
  ['test-kit', 'skill', 'write-tests', 'Generate unit tests for a function or module', ['tests']],
  ['test-kit', 'skill', 'debug-failure', 'Debug a failing test or an error stack trace and find the root cause', ['debug', 'tests']],
  ['docs-kit', 'skill', 'write-docs', 'Write and update documentation and README files from the code', ['docs']],
  ['docs-kit', 'command', 'changelog', 'Generate a changelog from git history', ['docs', 'git']],
  ['docs-kit', 'agent', 'api-docs', 'Agent that documents REST API endpoints', ['docs', 'api']],
  ['security-kit', 'hook', 'block-secrets', 'Blocks commits and tool calls that contain secrets or API keys', ['security']],
  ['security-kit', 'skill', 'security-audit', 'Audit code for vulnerabilities and insecure dependencies', ['security']],
  ['git-kit', 'command', 'commit', 'Create a conventional commit message from staged changes', ['git', 'commit']],
  ['git-kit', 'skill', 'branch-cleanup', 'Delete merged git branches and tidy the repository', ['git']],
  ['deploy-kit', 'command', 'deploy', 'Deploy the application to staging or production', ['deploy']],
  ['deploy-kit', 'mcp', 'github', 'MCP server (stdio): GitHub API access for issues and pull requests', ['github']],
  ['deploy-kit', 'hook', 'lint-on-save', 'Runs the linter and formatter after every file edit', ['lint']],
];

export function evalCatalog(): Catalog {
  const plugins: Plugin[] = Object.entries(PLUGINS).map(([id, p]) => ({
    id, name: id, version: '1.0.0', description: p.description, category: p.category, keywords: p.keywords,
    author: 'eval', license: 'MIT', install_command: `/plugin install ${id}@eval`, external: false, path: `plugins/${id}`,
    updated_at: null, readme_html: '', security: { hooks: [], mcp_servers: [], allowed_tools: [], flags: [] },
    artifact_ids: ROWS.filter((r) => r[0] === id).map((r) => `${id}:${r[1]}:${r[2]}`),
  }));
  const artifacts: Artifact[] = ROWS.map(([plugin, type, name, description, tags]) => ({
    id: `${plugin}:${type}:${name}`, type, plugin, name, description, tags, tools: [], body_excerpt: '', body_html: '',
    path: '', source_url: '', version: '1.0.0', updated_at: null,
  }));
  return {
    schema: 1, generated_at: '', commit: '', marketplace: { name: 'eval', description: '', repo: 'o/r', add_command: '' },
    plugins, artifacts, changelog: [],
  };
}
