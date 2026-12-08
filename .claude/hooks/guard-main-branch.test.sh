#!/usr/bin/env bash
# Tests for guard-main-branch.sh: feeds it hook JSON for sample commands and
# checks it allows (exit 0) or blocks (exit 2). Run with `yarn test:hooks`.
set -u

hook="$(cd "$(dirname "$0")" && pwd)/guard-main-branch.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Two throwaway repos: one on main, one on a feature branch (with a space in
# its path, to cover quoted cd targets).
export HOME="$tmp/home"
mkdir -p "$HOME"
main="$tmp/main-repo"
feat="$HOME/feat repo"
for repo in "$main" "$feat"; do
  git init -q -b main "$repo"
  git -C "$repo" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
done
git -C "$feat" switch -q -c feat/x

fails=0
check() {
  local want=$1 cwd=$2 cmd=$3 got
  jq -n --arg cwd "$cwd" --arg cmd "$cmd" '{cwd: $cwd, tool_input: {command: $cmd}}' |
    "$hook" 2>/dev/null
  got=$?
  if [ "$got" = "$want" ]; then
    echo "ok    exit $got  [$(basename "$cwd")] $cmd" | head -1
  else
    echo "FAIL  exit $got, want $want  [$(basename "$cwd")] $cmd"
    fails=$((fails + 1))
  fi
}

# Same repo as the shell's start directory (unchanged behavior).
check 2 "$main" 'git commit -m x'
check 0 "$feat" 'git commit -m x'
check 0 "$main" 'git status && ls'
check 2 "$main" 'git --no-pager commit -m x'
check 2 "$main" '(git commit -m x)'
check 2 "$feat" 'git push origin main'
check 2 "$feat" 'git push origin HEAD:main'
check 0 "$feat" 'git push -u origin feat/x && gh pr create --base main'
check 0 "$feat" 'git commit -m "see git push origin main"'
check 0 "$feat" "git commit -F - <<'EOF'
cd $main && git commit -m inside-heredoc
EOF"
check 2 "$main" 'git checkout -b x && git commit -m x'

# cd into another repo: judged by that repo's branch.
check 0 "$main" "cd \"$feat\" && git commit -m x"
check 0 "$main" "cd '$feat'; git status; git commit -m x"
check 0 "$main" 'cd ~/"feat repo" && git commit -m x'
check 0 "$main" 'cd "$HOME/feat repo" && git push -u origin feat/x'
check 2 "$feat" "cd $main && git commit -m x"
check 2 "$feat" 'cd ../../main-repo && git commit -m x'
check 2 "$feat" "cd $main && cd -P . && git push origin feat/x"
check 0 "$feat" "cd $main && ls && cd \"$feat\" && git commit -m x"

# git -C <dir>: judged by that directory's branch.
check 2 "$feat" "git -C $main commit -m x"
check 0 "$main" "git -C \"$feat\" commit -m x"
check 2 "$feat" "git --no-pager -C $main push origin feat/x"
check 2 "$feat" "git -C \"$feat\" push origin main"

# A cd target we can't resolve keeps the current dir (fail safe, not open).
check 2 "$main" "cd $main 2>/dev/null && git commit -m x"
check 2 "$main" 'cd sub >/dev/null; git push origin feat/x'
check 2 "$main" 'cd "$(git rev-parse --show-toplevel)" && git commit -m x'
check 2 "$main" 'cd $REPO && git commit -m x'
check 2 "$main" "cd \"$feat\" && cd - && git commit -m x"
check 2 "$main" "git -C \$REPO commit -m x"
check 0 "$feat" "cd $tmp/nowhere && git commit -m x"

# Other shapes: pushd, if/then, a git path, quoted or ref-path push targets.
check 0 "$main" "pushd \"$feat\" && git commit -m x"
check 2 "$feat" "if cd $main; then git commit -m x; fi"
check 2 "$main" '/usr/bin/git commit -m x'
check 2 "$feat" 'git push origin "main"'
check 2 "$feat" 'git push origin +main'
check 2 "$feat" 'git push origin feat/x:refs/heads/main'
mkdir -p "$feat/main"
check 0 "$feat" 'git -C main push origin feat/x'

if [ "$fails" -gt 0 ]; then
  echo "guard-main-branch: $fails failed"
  exit 1
fi
echo "guard-main-branch: all passed"
