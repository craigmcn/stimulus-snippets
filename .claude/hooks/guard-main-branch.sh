#!/usr/bin/env bash
# PreToolUse (Bash): block git commit/push while on main/master, or a push that
# targets main/master. Exit 2 blocks the call and shows stderr to Claude.
set -u

input=$(cat)
raw=$(printf '%s' "$input" | jq -r '.tool_input.command // ""')

# Ignore heredoc bodies, quoted strings and comments, so commit messages and PR
# bodies that mention "git push ... main" can't trigger a false block.
cmd=$(printf '%s' "$raw" | perl -0777 -pe '
  s/<<-?\s*[\x27"]?(\w+)[\x27"]?([^\n]*)\n.*?\n\s*\1[ \t]*(?=\n|$)/$2/gs;
  s/\x27[^\x27]*\x27/Q/gs;
  s/"(?:\\.|[^"\\])*"/Q/gs;
  s/(^|\s)#[^\n]*/$1/g;
')

# `git`, any global options (-C dir, -c k=v, --no-pager), then the subcommand.
git_re='git(\s+-{1,2}[A-Za-z-]+(=\S+|\s+\S+)?)*\s+'

printf '%s' "$cmd" | grep -Eq "(^|[;&|(]|\s)${git_re}(commit|push)(\s|\$)" || exit 0

# The hook input's cwd follows Claude into a worktree; CLAUDE_PROJECT_DIR
# stays at the main checkout, so it would report the wrong branch there.
dir=$(printf '%s' "$input" | jq -r '.cwd // empty')
dir="${dir:-${CLAUDE_PROJECT_DIR:-.}}"
branch=$(git -C "$dir" branch --show-current 2>/dev/null)

if [ "$branch" = "main" ] || [ "$branch" = "master" ]; then
  echo "Blocked: on '$branch'. Create a feature branch first, as its own command (git checkout -b type/short-name), then commit." >&2
  exit 2
fi

# Check only the push segment, so `git push && gh pr create --base main` passes.
if printf '%s' "$cmd" | tr ';&|\n' '\n\n\n\n' |
  grep -E "^\s*${git_re}push(\s|\$)" |
  grep -Eq '(\s|:)(main|master)(\s|$)'; then
  echo "Blocked: this push targets main/master. Push the feature branch and open a PR instead." >&2
  exit 2
fi

exit 0
