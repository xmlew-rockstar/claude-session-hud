#!/bin/bash
# Notification hook: fires a desktop notification for Claude Code notification
# events (permission prompts, idle, etc). Reads the event JSON on stdin.

payload="$(cat)"

find_notifier() {
  if command -v terminal-notifier >/dev/null 2>&1; then command -v terminal-notifier; return; fi
  for p in /opt/homebrew/bin/terminal-notifier /usr/local/bin/terminal-notifier; do
    [ -x "$p" ] && { echo "$p"; return; }
  done
}
notifier="$(find_notifier)"
[ -z "$notifier" ] && exit 0

project="$(printf '%s' "$payload" | jq -r '.cwd // ""')"
[ -n "$project" ] && project="$(basename "$project")"
ntype="$(printf '%s' "$payload" | jq -r '.notification_type // ""')"
message="$(printf '%s' "$payload" | jq -r '.message // "needs your attention"')"

title="Claude Code"
[ -n "$project" ] && title="Claude Code · $project"
subtitle="$ntype"
[ -z "$subtitle" ] && subtitle="notification"

"$notifier" -title "$title" -subtitle "$subtitle" -message "$message" -sound default
