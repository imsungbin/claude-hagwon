#!/usr/bin/env bash
# Verifies that tool-specific agent files are symlinks to the shared, tool-neutral originals.
# See "에이전트 하네스" in AGENTS.md.
set -euo pipefail
cd "$(dirname "$0")/.."

fail=0
check() { # <pointer> <expected relative target>
  local pointer=$1 expected=$2
  if [ ! -L "$pointer" ]; then
    echo "FAIL: $pointer is not a symlink (expected -> $expected)"; fail=1
  elif [ "$(readlink "$pointer")" != "$expected" ]; then
    echo "FAIL: $pointer -> $(readlink "$pointer") (expected -> $expected)"; fail=1
  elif [ ! -e "$pointer" ]; then
    echo "FAIL: $pointer -> $expected is dangling"; fail=1
  else
    echo "ok:   $pointer -> $expected"
  fi
}

check CLAUDE.md AGENTS.md
check .claude/skills ../.agents/skills

exit $fail
