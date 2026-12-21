#!/bin/sh
# PreToolUse guard for the SDD agents of this plugin. Plugin agents cannot declare hooks,
# so this runs for every call and picks the rules by agent_type:
#   spec-creator             writes only flat specs/*.md files (not plans)
#   implementation-planner   writes only flat specs/*.plan.md files
#   implementer              no history-changing git, no gh, no installs, no env files or lockfiles
# It only ever restricts: exit 2 = block the tool call, stderr is shown to Claude.
# A guard rail against mistakes, not a sandbox: a determined shell command can get around it.

input=$(cat)
# Everyone else passes immediately, with or without jq. A quote inside a JSON string is escaped,
# so this only matches the real top-level key.
agent=$(printf '%s' "$input" |
  grep -Eo '"agent_type"[[:space:]]*:[[:space:]]*"sdd-engineering:(spec-creator|implementation-planner|implementer)"' |
  head -n 1 | sed -E 's/.*:([a-z-]+)"$/\1/')
[ -n "$agent" ] || exit 0

block() {
  echo "$agent guard: $1 Do not work around this; report it instead (BLOCKED, or suggested edits outside scope)." >&2
  exit 2
}

command -v jq >/dev/null 2>&1 || block "jq is not installed, so the call cannot be checked."
tool=$(printf '%s' "$input" | jq -r '.tool_name // empty' 2>/dev/null) || block "unreadable hook input."
[ -n "$tool" ] || block "unreadable hook input."
path=$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' 2>/dev/null)

# Sets rel to the path inside the repository; blocks anything else.
repo_relative() {
  cwd=$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null)
  # The cwd's repository first: in a worktree CLAUDE_PROJECT_DIR still points at the original root.
  root=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || root=$CLAUDE_PROJECT_DIR
  [ -n "$root" ] || block "cannot find the repository root."
  case "$path" in
    */../* | */./* | */.. | *//*) block "the path must be normalised." ;;
    /*) ;;
    *) block "the path must be absolute." ;;
  esac
  [ -L "$path" ] && block "writing through a symlink is not allowed."
  # Resolve symlinked directories, so a link cannot lead outside the repository.
  dir=$(dirname "$path") tail=$(basename "$path")
  while [ ! -d "$dir" ]; do tail=$(basename "$dir")/$tail dir=$(dirname "$dir"); done
  real=$(cd -P "$dir" && pwd) || block "cannot resolve the path."
  case "$real/$tail" in
    "$root"/*) rel=${real#"$root"}/$tail rel=${rel#/} ;;
    *) block "writes outside the repository are not allowed." ;;
  esac
}

case "$agent" in
  spec-creator | implementation-planner)
    case "$tool" in
      Edit | Write | NotebookEdit)
        repo_relative
        case "$rel" in
          specs/*/* | */specs/*/*) block "specs/ is flat: no subfolders." ;;
          specs/*.md | */specs/*.md) ;;
          *) block "only .md files directly in a specs/ folder may be written." ;;
        esac
        case "$agent:$rel" in
          spec-creator:*.plan.md) block "plans belong to implementation-planner." ;;
          spec-creator:*) ;;
          implementation-planner:*.plan.md) ;;
          *) block "only specs/*.plan.md may be written." ;;
        esac
        ;;
      Bash) block "this agent does not run commands." ;;
    esac
    ;;
  implementer)
    case "$tool" in
      Edit | Write | NotebookEdit)
        case "/$path" in
          */.env.example | */.env.sample) ;;
          */.env | */.env.*) block "env and secret files are off limits." ;;
          */pnpm-lock.yaml | */package-lock.json | */npm-shrinkwrap.json | */yarn.lock | */bun.lock | */bun.lockb)
            block "lockfiles are not edited by hand." ;;
        esac
        ;;
      Bash)
        cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null)
        # Command position: start of line or after ; & | (, optionally after VAR=value.
        start='(^|[;&|(])[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'
        # Global options, with or without a value (git -C dir, pnpm --dir x).
        opts='([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*'
        end='([^[:alnum:]_-]|$)'
        protected='(-lock\.(yaml|json)|yarn\.lock|bun\.lockb?|\.env([[:space:]]|$))'
        has() { printf '%s\n' "$cmd" | grep -Eq "$1"; }

        has "${start}git${opts}[[:space:]]+(commit|push|reset|checkout|switch|restore|clean|stash|rebase|merge|revert|cherry-pick)${end}" &&
          block "git commands that change history or discard work are not allowed."
        has "${start}gh${end}" && block "the GitHub CLI is not allowed."
        has "${start}(pnpm|npm|yarn|bun)${opts}[[:space:]]+(add|install|i|ci|remove|rm|uninstall|update|up|upgrade)${end}" &&
          block "installing or changing dependencies is not allowed."
        has "${start}yarn[[:space:]]*($|[;&|)])" && block "a bare 'yarn' installs dependencies."
        has "${start}(rm|mv|cp|tee|sed[[:space:]]+-i)${end}[^;&|]*${protected}" &&
          block "that command changes a protected file."
        has ">[[:space:]]*[^[:space:];&|]*${protected}" &&
          block "redirecting into a protected file is not allowed."
        ;;
    esac
    ;;
esac
exit 0
