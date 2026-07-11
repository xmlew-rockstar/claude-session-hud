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

# Stuck/runaway detection (issue #6). A "busy" row can actually be blocked on an
# API error, spinning on the same tool call, or hung on a long/stalled operation.
# These are heuristics computed read-only from the transcript; see each site.
LOOP_N=5          # this many identical consecutive tool calls at the tail = loop
STALL_SECS=300    # busy + no transcript write for this long = "no output" (soft)
TAIL_LINES=400    # bound the per-refresh transcript scan for the health signals

# Collapse an API-error message into a short, glanceable label.
classify_err() {
  case "$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')" in
    *limit*)                                echo "rate limited" ;;
    *login*|*"logged in"*|*credential*)     echo "not logged in" ;;
    *"timed out"*|*timeout*)                echo "timed out" ;;
    *connect*|*socket*|*connection*)        echo "connection error" ;;
    *)                                      echo "API error" ;;
  esac
}

shopt -s nullglob
files=("$reg"/*.json)
if [ ${#files[@]} -eq 0 ]; then
  echo "[]"
  exit 0
fi

alive_pids=""
titles_tsv=""
ctx_tsv=""
health_tsv=""
for f in "${files[@]}"; do
  pid="$(jq -r '.pid // empty' "$f" 2>/dev/null)"
  [ -z "$pid" ] && continue
  kill -0 "$pid" 2>/dev/null || continue
  alive_pids="$alive_pids $pid"

  sid="$(jq -r '.sessionId // empty' "$f" 2>/dev/null)"
  [ -z "$sid" ] && continue
  rstatus="$(jq -r '.status // empty' "$f" 2>/dev/null)"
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

    # --- Health signal (issue #6): error > loop > stalled, first match wins. ---
    # All derived from a bounded tail so cost stays flat regardless of transcript
    # size. `fromjson?` skips any malformed line without aborting the stream.
    tailbuf="$(tail -n "$TAIL_LINES" "$tp" 2>/dev/null)"
    hstate=""; hdetail=""

    # Error/rate-limit: the last assistant message is an API-error message
    # (isApiErrorMessage). Independent of status - a rate-limited session may sit
    # in "idle"/"waiting" while blocked. If a newer non-error reply exists the
    # session recovered and this is empty.
    apierr="$(printf '%s\n' "$tailbuf" | grep '"type":"assistant"' | tail -1 \
      | jq -r 'if (.isApiErrorMessage == true)
               then ((.message.content // []) | if type=="array" then (map(.text // "") | join(" ")) else tostring end)
               else empty end' 2>/dev/null)"

    if [ -n "$apierr" ]; then
      hstate="error"; hdetail="$(classify_err "$apierr")"
    elif [ "$rstatus" = "busy" ]; then
      # Loop: the last LOOP_N tool calls are byte-identical (same name+input).
      lastsigs="$(printf '%s\n' "$tailbuf" \
        | jq -cR 'fromjson? // empty | select(.type=="assistant")
                  | (.message.content // []) | .[]? | select(.type=="tool_use") | {n:.name, i:.input}' 2>/dev/null \
        | tail -n "$LOOP_N")"
      sigcount="$(printf '%s\n' "$lastsigs" | grep -c .)"
      uniqcount="$(printf '%s\n' "$lastsigs" | sort -u | grep -c .)"
      # Stalled: busy but nothing written to the transcript for a while. A single
      # genuinely long tool (build/test) can trip this, so it's a soft signal.
      mtime="$(stat -f %m "$tp" 2>/dev/null || echo 0)"
      silent=$(( now - mtime ))

      if [ "$sigcount" -ge "$LOOP_N" ] && [ "$uniqcount" -eq 1 ]; then
        loname="$(printf '%s\n' "$lastsigs" | tail -1 | jq -r '.n // "tool"' 2>/dev/null)"
        hstate="loop"; hdetail="repeating ${loname:-tool}"
      elif [ "$silent" -ge "$STALL_SECS" ]; then
        hstate="stalled"; hdetail="no output $(( silent / 60 ))m"
      fi
    fi

    [ -n "$hstate" ] && health_tsv="$health_tsv$sid	$hstate	$hdetail
"
  fi
done

title_map="$(printf '%s' "$titles_tsv" | jq -R -s 'split("\n") | map(select(length>0) | split("\t")) | map({(.[0]): .[1]}) | add // {}')"
[ -z "$title_map" ] && title_map="{}"

ctx_map="$(printf '%s' "$ctx_tsv" | jq -R -s 'split("\n") | map(select(length>0) | split("\t")) | map({(.[0]): {contextTokens: ((.[1] | tonumber?) // 0), model: (.[2] // "")}}) | add // {}')"
[ -z "$ctx_map" ] && ctx_map="{}"

health_map="$(printf '%s' "$health_tsv" | jq -R -s 'split("\n") | map(select(length>0) | split("\t")) | map({(.[0]): {state: .[1], detail: (.[2] // "")}}) | add // {}')"
[ -z "$health_map" ] && health_map="{}"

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
  --argjson health "$health_map" \
  --argjson usage "$usage_json" '
  {
    sessions: (
  ($alive | split(" ") | map(select(length > 0) | tonumber)) as $live
  | map(select(.pid as $p | $live | index($p)))
  | map(
      ($activity[.sessionId] // {}) as $a
      | ($ctx[.sessionId] // {}) as $c
      | ($health[.sessionId] // null) as $h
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
          health: (if ($h.state // "") != "" then $h else null end),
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
