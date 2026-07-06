#!/bin/bash
# Raises the VS Code window whose workspace folder is the deepest ancestor of
# a session's cwd. Handles windows opened on a parent/monorepo folder (e.g.
# "Developer") that contains the session's repo.
# Usage: focus_session.sh <sessionId>

sid="$1"
[ -z "$sid" ] && exit 0

reg="$HOME/.claude/sessions"
cwd=""
for f in "$reg"/*.json; do
  if [ "$(jq -r '.sessionId // empty' "$f" 2>/dev/null)" = "$sid" ]; then
    cwd="$(jq -r '.cwd // empty' "$f" 2>/dev/null)"
    break
  fi
done
[ -z "$cwd" ] && exit 0

open -a "Visual Studio Code"

# Pick the window whose title's root-folder segment is the deepest path
# component of cwd. Match on "/<root>/" against cwd+"/" so partial names
# (Developer vs Developer2) don't false-match. Requires Accessibility
# permission for the app running this (e.g. Ubersicht); degrades to just
# bringing VS Code forward without it.
osascript - "$cwd" <<'OSA' >/dev/null 2>&1
on run argv
  set theCwd to (item 1 of argv) & "/"
  set bestOffset to 0
  set bestWin to missing value
  tell application "System Events"
    if not (exists process "Code") then return
    tell process "Code"
      repeat with w in windows
        set rootName to my lastSegment(title of w)
        if rootName is not "" then
          set needle to "/" & rootName & "/"
          if theCwd contains needle then
            set o to offset of needle in theCwd
            if o > bestOffset then
              set bestOffset to o
              set bestWin to w
            end if
          end if
        end if
      end repeat
      if bestWin is not missing value then
        set frontmost to true
        perform action "AXRaise" of bestWin
      end if
    end tell
  end tell
end run

on lastSegment(t)
  set AppleScript's text item delimiters to "—"
  set segs to text items of t
  set AppleScript's text item delimiters to ""
  set seg to item -1 of segs
  repeat while seg starts with " "
    set seg to text 2 thru -1 of seg
  end repeat
  repeat while seg ends with " "
    set seg to text 1 thru -2 of seg
  end repeat
  return seg
end lastSegment
OSA
