#!/usr/bin/env bash
# PreToolUse (Bash): block git commit/push on main/master, or a push that
# targets main/master. Exit 2 blocks the call and shows stderr to Claude.
# Tests: .claude/hooks/guard-main-branch.test.sh (yarn test:hooks).
set -u

input=$(cat)
raw=$(printf '%s' "$input" | jq -r '.tool_input.command // ""')

# The hook input's cwd follows Claude into a worktree; CLAUDE_PROJECT_DIR
# stays at the main checkout, so it would report the wrong branch there.
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty')
cwd="${cwd:-${CLAUDE_PROJECT_DIR:-$PWD}}"

# One line per git commit/push: "<commit|push>\t<dir it runs in>\t<targets main>".
# The dir follows `cd <dir>` and `git -C <dir>`, so a commit in another repo is
# judged by that repo's branch, not the one the shell started in.
targets=$(printf '%s' "$raw" | CWD="$cwd" perl -0777 -ne '
  my $s = $_;
  # Heredoc bodies are data (commit messages, PR bodies), not commands.
  $s =~ s/<<-?\s*[\x27"]?(\w+)[\x27"]?([^\n]*)\n.*?\n\s*\1[ \t]*(?=\n|$)/$2/gs;
  # Quoted strings become placeholders, so their text never matches as a
  # command, but a quoted cd or -C path can still be resolved.
  my @q;
  $s =~ s/\x27([^\x27]*)\x27/push @q, $1; "\0" . $#q . "\0"/ge;
  $s =~ s/"((?:\\.|[^"\\])*)"/my $v = $1; $v =~ s{\\(.)}{$1}g; push @q, $v; "\0" . $#q . "\0"/ge;
  $s =~ s/(^|\s)#[^\n]*/$1/g;

  my $home = $ENV{HOME} // "";
  my $path_in = sub {
    my ($base, $p) = @_;
    $p =~ s/\0(\d+)\0/$q[$1]/g;
    $p =~ s{^(?:~|\$HOME|\$\{HOME\})(?=/|$)}{$home};
    return $p =~ m{^/} ? $p : "$base/$p";
  };

  my $dir = $ENV{CWD};
  for my $seg (split /\n|;|&&|\|\||[|&]/, $s) {
    $seg =~ s/^[\s({]+//;
    $seg =~ s/\s+$//;
    if ($seg =~ /^cd(?:\s+(.*))?$/) {
      my @args = grep { !/^-/ } split /\s+/, ($1 // "");
      $dir = @args ? $path_in->($dir, $args[-1]) : $home;
      next;
    }
    # `git`, any global options (-C dir, -c k=v, --no-pager), then the subcommand.
    next unless $seg =~ /(?:^|\s)git((?:\s+-{1,2}[A-Za-z-]+(?:=\S+|\s+\S+)?)*)\s+(commit|push)(?=\s|$)/;
    my ($opts, $sub) = ($1, $2);
    my $gdir = $dir;
    $gdir = $path_in->($gdir, $1) while $opts =~ /-C\s+(\S+)/g;
    my $main = ($sub eq "push" && $seg =~ /(\s|:)(main|master)(\s|$)/) ? 1 : 0;
    print "$sub\t$gdir\t$main\n";
  }
')

while IFS=$'\t' read -r sub dir main; do
  [ -n "$sub" ] || continue
  branch=$(git -C "$dir" branch --show-current 2>/dev/null)
  if [ "$branch" = "main" ] || [ "$branch" = "master" ]; then
    where=""
    [ "$dir" = "$cwd" ] || where=" in $dir"
    echo "Blocked: on '$branch'$where. Create a feature branch first, as its own command (git checkout -b type/short-name), then $sub." >&2
    exit 2
  fi
  if [ "$sub" = "push" ] && [ "$main" = "1" ]; then
    echo "Blocked: this push targets main/master. Push the feature branch and open a PR instead." >&2
    exit 2
  fi
done <<<"$targets"

exit 0
