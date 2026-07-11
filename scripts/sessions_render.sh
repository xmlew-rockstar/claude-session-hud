#!/bin/bash
# Emits a JSON array of LIVE Claude Code sessions for the Ubersicht widget.
# Identity/status: Claude Code registry ~/.claude/sessions/*.json (keyed by pid).
# Title: latest ai-title entry from the session transcript.
# Activity: ~/.claude/session-activity/*.json (joined by sessionId).
# Only sessions whose pid is actually alive are included.
#
# NOTE: reads Claude Code's undocumented internal registry + transcript format.
# Best-effort; may need updating if Claude Code changes those formats.

reg="$HOME/.claude/sessions"
act="$HOME/.claude/session-activity"
proj="$HOME/.claude/projects"
now="$(date +%s)"

shopt -s nullglob
files=("$reg"/*.json)
if [ ${#files[@]} -eq 0 ]; then
  echo "[]"
  exit 0
fi

alive_pids=""
titles_tsv=""
ctx_tsv=""
for f in "${files[@]}"; do
  pid="$(jq -r '.pid // empty' "$f" 2>/dev/null)"
  [ -z "$pid" ] && continue
  kill -0 "$pid" 2>/dev/null || continue
  alive_pids="$alive_pids $pid"

  sid="$(jq -r '.sessionId // empty' "$f" 2>/dev/null)"
  [ -z "$sid" ] && continue
  # Locate the session transcript by its globally-unique sessionId rather than
  # reconstructing Claude Code's cwd->project-dir encoding (which maps both '/'
  # and '.' to '-', plus other rules we don't want to track).
  tp=""
  for cand in "$proj"/*/"$sid".jsonl; do
    [ -f "$cand" ] && { tp="$cand"; break; }
  done
  if [ -n "$tp" ]; then
    title="$(grep '"type":"ai-title"' "$tp" 2>/dev/null | tail -1 | jq -r '.aiTitle // empty' 2>/dev/null)"
    [ -n "$title" ] && titles_tsv="$titles_tsv$sid	$title
"

    # Context-window usage: tokens fed to the model on the most recent main-chain
    # (non-sidechain) turn = input + cache_creation + cache_read of its usage block.
    # This is what occupies the context window and matches Claude Code's own /context.
    cj="$(grep '"type":"assistant"' "$tp" 2>/dev/null \
      | jq -c 'select((.isSidechain // false) == false)
               | (.message.usage // {}) as $u
               | {c: (($u.input_tokens // 0) + ($u.cache_creation_input_tokens // 0) + ($u.cache_read_input_tokens // 0)),
                  m: (.message.model // "")}' 2>/dev/null \
      | tail -1)"
    ctok="$(printf '%s' "$cj" | jq -r '.c // 0' 2>/dev/null)"; [ -z "$ctok" ] && ctok=0
    cmodel="$(printf '%s' "$cj" | jq -r '.m // ""' 2>/dev/null)"
    ctx_tsv="$ctx_tsv$sid	$ctok	$cmodel
"
  fi
done

title_map="$(printf '%s' "$titles_tsv" | jq -R -s 'split("\n") | map(select(length>0) | split("\t")) | map({(.[0]): .[1]}) | add // {}')"
[ -z "$title_map" ] && title_map="{}"

ctx_map="$(printf '%s' "$ctx_tsv" | jq -R -s 'split("\n") | map(select(length>0) | split("\t")) | map({(.[0]): {contextTokens: ((.[1] | tonumber?) // 0), model: (.[2] // "")}}) | add // {}')"
[ -z "$ctx_map" ] && ctx_map="{}"

actfiles=("$act"/*.json)
if [ ${#actfiles[@]} -gt 0 ]; then
  activity_map="$(jq -s 'map({(.session_id): {activity, kind, updated_at}}) | add // {}' "${actfiles[@]}" 2>/dev/null)"
fi
[ -z "$activity_map" ] && activity_map="{}"

# Account-wide usage limits (5h / weekly / Fable), refreshed out-of-band by
# usage_poll.sh into this cache. Absent until the poller has run once.
usage_json="$(cat "$HOME/.claude/session-hud/usage.json" 2>/dev/null)"
[ -z "$usage_json" ] && usage_json="null"

jq -s \
  --argjson now "$now" \
  --arg alive "$alive_pids" \
  --argjson activity "$activity_map" \
  --argjson titles "$title_map" \
  --argjson ctx "$ctx_map" \
  --argjson usage "$usage_json" '
  {
    sessions: (
  ($alive | split(" ") | map(select(length > 0) | tonumber)) as $live
  | map(select(.pid as $p | $live | index($p)))
  | map(
      ($activity[.sessionId] // {}) as $a
      | ($ctx[.sessionId] // {}) as $c
      | {
          pid,
          sessionId,
          name: (.name // "session"),
          title: ($titles[.sessionId] // ""),
          contextTokens: ($c.contextTokens // 0),
          model: ($c.model // ""),
          status: (
            if ($a.kind // "") == "needs-you" then "needs-you"
            else (.status // "idle") end
          ),
          activity: ($a.activity // ""),
          cwd: (.cwd // ""),
          project: ((.cwd // "") | split("/") | last),
          age: ($now - (((.updatedAt // 0) / 1000) | floor))
        }
    )
  | sort_by([
      (if .status == "needs-you" then 0 elif .status == "busy" then 1 else 2 end),
      .age
    ])
    ),
    usage: $usage
  }
' "${files[@]}" 2>/dev/null || echo '{"sessions":[],"usage":null}'
