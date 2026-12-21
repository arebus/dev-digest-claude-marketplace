export type ItemType = 'plugin' | 'skill' | 'agent' | 'command' | 'hook' | 'mcp';

export interface HookInfo { event: string; matcher: string; type: string; command: string }
export interface McpInfo { name: string; transport: string; command_or_url: string }
export interface Security {
  hooks: HookInfo[];
  mcp_servers: McpInfo[];
  allowed_tools: string[];
  flags: string[];
}

export interface Plugin {
  id: string; name: string; version: string | null; description: string; category: string;
  keywords: string[]; author: string; license: string | null; install_command: string;
  external: boolean; path: string | null; updated_at: string | null; readme_html: string;
  security: Security; artifact_ids: string[];
}

export interface Artifact {
  id: string; type: Exclude<ItemType, 'plugin'>; plugin: string; name: string; description: string;
  tags: string[]; tools: string[]; body_excerpt: string; body_html: string; path: string;
  source_url: string; version: string | null; updated_at: string | null;
}

export interface ChangelogEntry { plugin: string; version: string; date: string; summary: string }

export interface Catalog {
  schema: number; generated_at: string; commit: string;
  marketplace: { name: string; description: string; repo: string; add_command: string };
  plugins: Plugin[]; artifacts: Artifact[]; changelog: ChangelogEntry[];
}

/** Uniform shape used by search, filters and cards: plugins and artifacts side by side. */
export interface Item {
  id: string; type: ItemType; name: string; plugin: string; description: string;
  tags: string[]; tools: string[]; body: string; category: string; author: string;
  flags: string[]; hasHooks: boolean; hasMcp: boolean; hasBash: boolean;
}
