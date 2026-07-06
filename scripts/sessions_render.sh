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
for f in "${files[@]}"; do
  pid="$(jq -r '.pid // empty' "$f" 2>/dev/null)"
  [ -z "$pid" ] && continue
  kill -0 "$pid" 2>/dev/null || continue
  alive_pids="$alive_pids $pid"

  sid="$(jq -r '.sessionId // empty' "$f" 2>/dev/null)"
  cwd="$(jq -r '.cwd // empty' "$f" 2>/dev/null)"
  [ -z "$sid" ] && continue
  tp="$proj/$(printf '%s' "$cwd" | sed 's#/#-#g')/$sid.jsonl"
  if [ -f "$tp" ]; then
    title="$(grep '"type":"ai-title"' "$tp" 2>/dev/null | tail -1 | jq -r '.aiTitle // empty' 2>/dev/null)"
    [ -n "$title" ] && titles_tsv="$titles_tsv$sid	$title
"
  fi
done

title_map="$(printf '%s' "$titles_tsv" | jq -R -s 'split("\n") | map(select(length>0) | split("\t")) | map({(.[0]): .[1]}) | add // {}')"
[ -z "$title_map" ] && title_map="{}"

actfiles=("$act"/*.json)
if [ ${#actfiles[@]} -gt 0 ]; then
  activity_map="$(jq -s 'map({(.session_id): {activity, kind, updated_at}}) | add // {}' "${actfiles[@]}" 2>/dev/null)"
fi
[ -z "$activity_map" ] && activity_map="{}"

jq -s \
  --argjson now "$now" \
  --arg alive "$alive_pids" \
  --argjson activity "$activity_map" \
  --argjson titles "$title_map" '
  ($alive | split(" ") | map(select(length > 0) | tonumber)) as $live
  | map(select(.pid as $p | $live | index($p)))
  | map(
      ($activity[.sessionId] // {}) as $a
      | {
          pid,
          sessionId,
          name: (.name // "session"),
          title: ($titles[.sessionId] // ""),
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
' "${files[@]}" 2>/dev/null || echo "[]"
