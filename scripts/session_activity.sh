#!/bin/bash
# Enriches the session widget with "what step is it on" info.
# Called by PreToolUse / UserPromptSubmit / Notification / Stop / SessionEnd.
# Writes ~/.claude/session-activity/<session_id>.json, joined onto the
# registry (by sessionId) at render time. Never writes into ~/.claude/sessions.

payload="$(cat)"
dir="$HOME/.claude/session-activity"
mkdir -p "$dir"

sid="$(printf '%s' "$payload" | jq -r '.session_id // empty')"
[ -z "$sid" ] && exit 0

file="$dir/$sid.json"
event="$(printf '%s' "$payload" | jq -r '.hook_event_name // empty')"

case "$event" in
  Stop|SessionEnd)
      rm -f "$file"
      exit 0 ;;
  UserPromptSubmit)
      activity="thinking"; kind="busy" ;;
  Notification)
      ntype="$(printf '%s' "$payload" | jq -r '.notification_type // empty')"
      if [ "$ntype" = "permission_prompt" ]; then
        activity="awaiting permission"; kind="needs-you"
      else
        exit 0
      fi ;;
  PreToolUse)
      kind="busy"
      activity="$(printf '%s' "$payload" | jq -r '
        .tool_name as $t | (.tool_input // {}) as $i
        | ($t) + (
            if $t == "Bash" then ": " + (($i.description // ($i.command // "")) | tostring | split("\n")[0])
            elif ($t == "Edit" or $t == "Write" or $t == "Read" or $t == "NotebookEdit")
              then " " + (($i.file_path // "") | tostring | split("/") | last)
            elif ($t == "Grep" or $t == "Glob") then ": " + (($i.pattern // "") | tostring)
            elif ($t == "Task" or $t == "Agent") then ": " + (($i.description // "") | tostring)
            elif ($t == "WebFetch") then ": " + (($i.url // "") | tostring)
            else "" end
          ) | .[0:48]
      ')" ;;
  *)
      exit 0 ;;
esac

tmp="$file.tmp.$$"
jq -n \
  --arg sid "$sid" \
  --arg activity "$activity" \
  --arg kind "$kind" \
  --argjson ts "$(date +%s)" \
  '{session_id:$sid, activity:$activity, kind:$kind, updated_at:$ts}' \
  > "$tmp" && mv -f "$tmp" "$file"
