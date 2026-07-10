#!/bin/bash
# Adaptive usage-limit poller. launchd runs this often (every ~60s), but it only
# spawns `claude -p /usage` when warranted, so poll frequency tracks how fast the
# conversation - and therefore usage - is actually growing:
#
#   - floor:   never poll more than once per MIN_INTERVAL
#   - ceiling: always poll at least once per MAX_INTERVAL (catches limit resets
#              even when nothing is happening)
#   - burn:    poll early once >= BURN_LINES new transcript lines have accrued
#              across live sessions since the last poll. Subagent-heavy work lands
#              as sidechain lines in the session transcript, so this captures the
#              "I'm burning usage fast right now" case without extra plumbing.
#   - trigger: if $hud/poll-trigger exists, poll now (respecting the floor). Any
#              Claude Code hook - or you - can `touch` it to force a refresh.
#
# The gate (line counting) is cheap and spawns nothing; only an actual poll runs
# `claude`. Reading /usage has no supported local cache or API, so spawning the
# CLI is the only route; this keeps that spawn proportional to real activity.
#
# NOTE: /usage prints human-readable text with no stable contract. Parsed
# best-effort; may need updating if Claude Code changes the wording.

set -uo pipefail
export PATH="$HOME/.local/bin:$HOME/.claude/local:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"

hud="$HOME/.claude/session-hud"
cache="$hud/usage.json"
state="$hud/poll-state"        # "<last_poll_epoch> <total_lines_at_last_poll>"
trigger="$hud/poll-trigger"
polldir="$hud/poll"            # dedicated cwd so throwaway transcripts are easy to purge
mkdir -p "$polldir"

MIN_INTERVAL=120               # floor: >= 2 min between polls
MAX_INTERVAL=2700              # ceiling: <= 45 min between polls
BURN_LINES=80                  # new transcript lines that trigger an early poll

reg="$HOME/.claude/sessions"
proj="$HOME/.claude/projects"
now="$(date +%s)"

# Cheap activity proxy: total transcript lines across LIVE sessions right now.
total=0
shopt -s nullglob
for f in "$reg"/*.json; do
  pid="$(jq -r '.pid // empty' "$f" 2>/dev/null)"; [ -z "$pid" ] && continue
  kill -0 "$pid" 2>/dev/null || continue
  sid="$(jq -r '.sessionId // empty' "$f" 2>/dev/null)"; [ -z "$sid" ] && continue
  cwd="$(jq -r '.cwd // empty' "$f" 2>/dev/null)"
  # Claude Code encodes the cwd into the project dir name mapping both "/" and "." to "-".
  tp="$proj/$(printf '%s' "$cwd" | sed 's#[/.]#-#g')/$sid.jsonl"
  [ -f "$tp" ] && total=$(( total + $(wc -l < "$tp" 2>/dev/null || echo 0) ))
done

last_poll=0; last_lines=0
[ -f "$state" ] && read -r last_poll last_lines < "$state" 2>/dev/null
[[ "$last_poll" =~ ^[0-9]+$ ]] || last_poll=0
[[ "$last_lines" =~ ^[0-9]+$ ]] || last_lines=0

elapsed=$(( now - last_poll ))
burn=$(( total - last_lines )); [ "$burn" -lt 0 ] && burn=0

should=0
if [ "$elapsed" -ge "$MIN_INTERVAL" ]; then
  if [ -f "$trigger" ] || [ "$elapsed" -ge "$MAX_INTERVAL" ] || [ "$burn" -ge "$BURN_LINES" ]; then
    should=1
  fi
fi
[ "$should" -eq 0 ] && exit 0

command -v claude >/dev/null 2>&1 || exit 0
command -v jq >/dev/null 2>&1 || exit 0

out="$(cd "$polldir" && timeout 90 claude -p "/usage" 2>/dev/null)"

# Purge the throwaway transcript(s) this poll created (match by dir basename;
# Claude Code's exact cwd-encoding scheme is not something we want to hard-code).
for pd in "$proj/"*session-hud-poll; do
  [ -d "$pd" ] && find "$pd" -name '*.jsonl' -delete 2>/dev/null
done

# Advance the poll clock/anchor and consume the trigger even if parsing fails,
# so a changed /usage format can't turn this into a hot spawn loop.
printf '%s %s\n' "$now" "$total" > "$state"
rm -f "$trigger" 2>/dev/null

[ -z "$out" ] && exit 0

pct()   { printf '%s\n' "$out" | grep -iF "$1" | grep -oE '[0-9]+% used' | grep -oE '[0-9]+' | head -1; }
reset() { printf '%s\n' "$out" | grep -iF "$1" | sed -E 's/.*resets ([^(]*).*/\1/' | sed 's/[[:space:]]*$//' | head -1; }

s_pct="$(pct 'Current session')"
w_pct="$(pct 'Current week (all models)')"
f_pct="$(pct 'Current week (Fable)')"
[ -z "$s_pct" ] && exit 0   # format changed - keep the last good cache

jq -n \
  --argjson ts "$now" \
  --argjson s "${s_pct:-null}" --argjson w "${w_pct:-null}" --argjson f "${f_pct:-null}" \
  --arg sr "$(reset 'Current session')" \
  --arg wr "$(reset 'Current week (all models)')" \
  --arg fr "$(reset 'Current week (Fable)')" \
  '{updatedAt:$ts, fiveHour:{pct:$s, reset:$sr}, weekly:{pct:$w, reset:$wr}, fable:{pct:$f, reset:$fr}}' \
  > "$cache.tmp" && mv "$cache.tmp" "$cache"
