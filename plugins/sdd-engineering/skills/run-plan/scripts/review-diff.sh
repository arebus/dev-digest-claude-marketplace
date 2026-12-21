#!/bin/sh
# Builds what a reviewer agent needs for a change set, without lockfiles and run artifacts.
# Usage: review-diff.sh [--exclude <glob>]... <out-dir> [base]
#   base: HEAD (default, uncommitted work) or e.g. main; --exclude drops generated files
# Writes: files.txt     status, +added -removed, path
#         changes.diff  hunks of MODIFIED files only; added files are read from the repo
#         code.diff     the same, without Markdown
set -eu
usage() { echo "usage: review-diff.sh [--exclude <glob>]... <out-dir> [base]" >&2; exit 1; }

# Exclusions are collected as git pathspecs, one per line.
nl='
'
excludes=':(exclude,glob)**/pnpm-lock.yaml
:(exclude,glob)**/package-lock.json
:(exclude,glob)**/yarn.lock
:(exclude,glob)**/bun.lock
:(exclude,glob)**/bun.lockb
:(exclude).sdd'
while [ $# -gt 0 ]; do
  case "$1" in
    --exclude) [ $# -ge 2 ] || usage; excludes="$excludes$nl:(exclude,glob)$2"; shift 2 ;;
    -*) usage ;;
    *) break ;;
  esac
done
[ $# -ge 1 ] || usage

mkdir -p "$1"
out=$(cd "$1" && pwd -P)
base=${2:-HEAD}
root=$(git rev-parse --show-toplevel)
cd "$root"
[ "$base" = HEAD ] || base=$(git merge-base "$base" HEAD)
# The output itself is never part of the change set.
case "$out/" in "$root"/*/) excludes="$excludes$nl:(exclude)${out#"$root"/}" ;; esac

# "$@" becomes the pathspec list.
set -f
IFS=$nl
# shellcheck disable=SC2086
set -- . $excludes
unset IFS
set +f

tab=$(printf '\t')
{
  git -c core.quotePath=false diff --no-renames --name-status "$base" -- "$@" |
    while IFS="$tab" read -r status path; do
      stat=$(git --literal-pathspecs diff --no-renames --numstat "$base" -- "$path" |
        awk -F'\t' '{printf "+%s -%s", $1, $2}')
      printf '%s %s %s\n' "$status" "$stat" "$path"
    done
  git -c core.quotePath=false ls-files --others --exclude-standard -- "$@" |
    while IFS= read -r path; do
      [ -f "$path" ] || continue
      printf 'A +%s -0 %s\n' "$(wc -l <"$path" | tr -d ' ')" "$path"
    done
} >"$out/files.txt"

git diff --no-renames --diff-filter=ad "$base" -- "$@" >"$out/changes.diff"
git diff --no-renames --diff-filter=ad "$base" -- "$@" ':(exclude,glob)**/*.md' >"$out/code.diff"

echo "files:        $out/files.txt ($(wc -l <"$out/files.txt" | tr -d ' ') files, $(grep -c '^A ' "$out/files.txt" || true) added)"
echo "changes.diff: $out/changes.diff ($(wc -c <"$out/changes.diff" | tr -d ' ') bytes)"
echo "code.diff:    $out/code.diff ($(wc -c <"$out/code.diff" | tr -d ' ') bytes)"
