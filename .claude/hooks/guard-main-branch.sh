#!/usr/bin/env bash
# PreToolUse (Bash): block git commit/push while on main/master, or a push that
# targets main/master. Exit 2 blocks the call and shows stderr to Claude.
set -u

cmd=$(jq -r '.tool_input.command // ""')
printf '%s' "$cmd" | grep -Eq '(^|[;&|(]|\s)git\s+(-C\s+\S+\s+)?(commit|push)(\s|$)' || exit 0

dir="${CLAUDE_PROJECT_DIR:-.}"
branch=$(git -C "$dir" branch --show-current 2>/dev/null)

if [ "$branch" = "main" ] || [ "$branch" = "master" ]; then
  echo "Blocked: on '$branch'. Create a feature branch first (git checkout -b type/short-name), then commit." >&2
  exit 2
fi

# Check only the push segment, so `git push && gh pr create --base main` passes.
if printf '%s' "$cmd" | tr ';&|\n' '\n\n\n\n' |
  grep -E '^\s*git\s+(-C\s+\S+\s+)?push\b' |
  grep -Eq '(\s|:)(main|master)(\s|$)'; then
  echo "Blocked: this push targets main/master. Push the feature branch and open a PR instead." >&2
  exit 2
fi

exit 0
