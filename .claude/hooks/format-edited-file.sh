#!/usr/bin/env bash
# PostToolUse (Edit|Write): run Prettier on the edited file so format:check
# failures don't reach the pre-commit hook. Files outside the repo are skipped.
set -u

file=$(jq -r '.tool_response.filePath // .tool_input.file_path // ""')
dir="${CLAUDE_PROJECT_DIR:-.}"

case "$file" in
  "$dir"/*) ;;
  *) exit 0 ;;
esac
case "$file" in
  "$dir"/node_modules/* | "$dir"/docs/node_modules/*) exit 0 ;;
esac

# Fresh clones and new worktrees have no node_modules yet; don't error on every edit.
bin="$dir/node_modules/.bin/prettier"
[ -x "$bin" ] || exit 0

"$bin" --write --ignore-unknown --log-level warn "$file"
