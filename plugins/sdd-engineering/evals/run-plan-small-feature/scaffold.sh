#!/bin/bash
# Fixture for run-plan: a zero-dependency Node repo on a feature branch with an approved plan.
set -euo pipefail
mkdir -p src test specs

cat > package.json <<'JSON'
{ "name": "strings-fixture", "private": true, "type": "module", "scripts": { "test": "node --test" } }
JSON
printf '.sdd/\n' > .gitignore
cat > CLAUDE.md <<'MD'
# strings-fixture
Small string helpers. One module per helper in `src/`, its tests in `test/`. No dependencies. Test: `node --test`.
MD
cat > src/capitalize.js <<'JS'
export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
JS
cat > test/capitalize.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capitalize } from '../src/capitalize.js';

test('capitalizes the first letter', () => {
  assert.equal(capitalize('abc'), 'Abc');
});
JS
cat > specs/slugify.md <<'MD'
# Spec: slugify
Status: approved

- AC-01: WHEN `slugify(text)` is called with a string, THE SYSTEM SHALL return it lowercased, with every run of characters other than a-z and 0-9 replaced by one `-`.
- AC-02: THE SYSTEM SHALL remove leading and trailing `-` from the result.
- AC-03: IF the argument is not a string, THEN THE SYSTEM SHALL throw a TypeError.
MD
cat > specs/slugify.plan.md <<'MD'
# Implementation Plan: slugify

## Requirements source
specs/slugify.md

## Requirements
| id | statement | origin | how it is checked |
|---|---|---|---|
| REQ-01 | `slugify(text)` returns the text lowercased, with every run of characters other than a-z and 0-9 replaced by one `-` | AC-01 | unit test |
| REQ-02 | leading and trailing `-` are removed from the result | AC-02 | unit test |
| REQ-03 | a non-string argument throws a TypeError | AC-03 | unit test |

## Non-goals
None

## Execution mode
Execution mode: multi

## Context used
CLAUDE.md, specs/slugify.md

## Affected modules
| module | path | new or modify | reuse |
|---|---|---|---|
| lib | src/slugify.js, test/slugify.test.js | new | style of src/capitalize.js |

## Contracts
`export function slugify(text: string): string` in src/slugify.js

## Skills for implementation
None

## Steps
1. Add `slugify` with its tests · REQ-01, REQ-02, REQ-03 · src/slugify.js, test/slugify.test.js · tests: one per REQ · depends on: none · track: lib

## Parallel tracks
| track | steps | boundaries | wave |
|---|---|---|---|
| lib | 1 | src/**, test/** | 1 |

## Agent handoffs
run `/sdd-engineering:run-plan plan=specs/slugify.plan.md`

## Verification
node --test    (repository root)

## Risks & constraints
Do not edit: package.json

## Open questions
None
MD

git init -q -b main
commit() { git -c user.name=eval -c user.email=eval@example.invalid -c commit.gpgsign=false "$@"; }
commit add -A
commit commit -qm 'fixture'
commit switch -qc feat/slugify
