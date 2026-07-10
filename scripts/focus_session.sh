#!/bin/bash
# Focuses the host app / window / tab for a Claude Code session.
#
# The host app is detected by walking the process tree from the session's pid
# up to the owning .app bundle (Claude Code's registry doesn't record it).
# Dispatch:
#   - VS Code + forks : raise the window whose workspace folder is the deepest
#                       ancestor of the session cwd (Accessibility).
#   - Terminal.app    : select the tab whose tty matches the session (Automation).
#   - herdr           : raise the GUI host by bundle id, then surface the exact
#                       workspace+tab over herdr's socket API (see below).
#   - anything else   : activate the correct app (best-effort, app-level only).
# The correct app is always brought forward first (needs no special permission);
# the precise window/tab raise is best-effort on top of that.
#
# Daemon-reparented multiplexers (herdr, tmux, screen, ssh) break the tree walk:
# the shell is reparented to a daemon under launchd, so no .app ancestor exists.
# The session's *environment* still names the host, so when the walk comes up
# empty we fall back to `ps eww` on the pid (__CFBundleIdentifier / HERDR_*).
#
# Usage: focus_session.sh <sessionId>

sid="$1"
[ -z "$sid" ] && exit 0

reg="$HOME/.claude/sessions"
cwd=""
pid=""
for f in "$reg"/*.json; do
  if [ "$(jq -r '.sessionId // empty' "$f" 2>/dev/null)" = "$sid" ]; then
    cwd="$(jq -r '.cwd // empty' "$f" 2>/dev/null)"
    pid="$(jq -r '.pid // empty' "$f" 2>/dev/null)"
    break
  fi
done
[ -z "$pid" ] && exit 0

# Guard against a stale registry pid that macOS may have recycled for an
# unrelated process: only act if the pid is still a Claude process. Without
# this, a reused pid could focus (open -a) a completely unrelated app.
case "$(ps -o comm= -p "$pid" 2>/dev/null)" in
  claude | */claude) ;;
  *) exit 0 ;;
esac

# Read one variable from a process's environment. macOS has no /proc, so
# `ps eww` is the only way to see another process's env; the values we need
# (bundle id, herdr ids) contain no spaces, so splitting on whitespace is safe.
proc_env() { ps eww -p "$1" 2>/dev/null | tr ' ' '\n' | sed -n "s/^$2=//p" | head -1; }
sess_env() { proc_env "$pid" "$1"; }

# Resolve the host .app by walking ancestors of the claude pid.
hostapp=""
cur="$pid"
depth=0
while [ -n "$cur" ] && [ "$cur" != "1" ] && [ "$cur" != "0" ] && [ "$depth" -lt 20 ]; do
  comm="$(ps -o comm= -p "$cur" 2>/dev/null)"
  case "$comm" in
    *.app/Contents/MacOS/*)
      hostapp="$(printf '%s' "$comm" | sed 's#\.app/.*#.app#; s#.*/##')"
      break ;;
  esac
  cur="$(ps -o ppid= -p "$cur" 2>/dev/null | tr -d ' ')"
  depth=$(( depth + 1 ))
done
# herdr: the tree walk can't reach the GUI host (shell is reparented to the
# herdr daemon), and the tty-tab match can't work either (all panes multiplex
# into one tty). Focus the exact workspace+tab over the socket, then raise the
# host terminal so it comes forward already showing the right pane.
#
# The pane's own env is NOT a reliable host signal: herdr fabricates the pane's
# terminal identity (it reports Apple_Terminal regardless of the real host). The
# true GUI app is read from the herdr *client* process - the `herdr` attached to
# a real terminal - whose env carries the actual __CFBundleIdentifier.
if [ -n "$(sess_env HERDR_PANE_ID)" ]; then
  if command -v herdr >/dev/null 2>&1; then
    hsock="$(sess_env HERDR_SOCKET_PATH)"
    hws="$(sess_env HERDR_WORKSPACE_ID)"
    htab="$(sess_env HERDR_TAB_ID)"
    [ -n "$hws" ]  && HERDR_SOCKET_PATH="$hsock" herdr workspace focus "$hws" >/dev/null 2>&1
    [ -n "$htab" ] && HERDR_SOCKET_PATH="$hsock" herdr tab focus "$htab" >/dev/null 2>&1
  fi
  for hp in $(pgrep -x herdr 2>/dev/null); do
    case "$(ps -o command= -p "$hp" 2>/dev/null)" in *" server" | *" server "*) continue ;; esac
    b="$(proc_env "$hp" __CFBundleIdentifier)"
    [ -n "$b" ] && { open -b "$b" 2>/dev/null; break; }
  done
  exit 0
fi

# Host undetermined by the tree walk. Other daemon-reparented multiplexers
# (tmux, screen, ssh) still name the GUI host in the env - at least bring the
# correct app forward rather than silently doing nothing.
if [ -z "$hostapp" ]; then
  cfbundle="$(sess_env __CFBundleIdentifier)"
  [ -n "$cfbundle" ] && open -b "$cfbundle" 2>/dev/null
  exit 0
fi

appname="${hostapp%.app}"

focus_vscode_window() {
  # $1 = System Events process name for this editor
  [ -z "$cwd" ] && return
  osascript - "$1" "$cwd" <<'OSA' >/dev/null 2>&1
on run argv
  set procName to item 1 of argv
  set theCwd to (item 2 of argv) & "/"
  set bestOffset to 0
  set bestWin to missing value
  tell application "System Events"
    if not (exists process procName) then return
    tell process procName
      repeat with w in windows
        -- Deepest cwd match across all windows wins. Splitting is done in a
        -- handler on a plain string; doing `text items of (title of w)` inline
        -- here misroutes to System Events as a UI accessor (error -1700).
        set o to my segOffset((title of w) as text, theCwd)
        if o > bestOffset then
          set bestOffset to o
          set bestWin to w
        end if
      end repeat
      if bestWin is not missing value then
        set frontmost to true
        perform action "AXRaise" of bestWin
      end if
    end tell
  end tell
end run

-- Deepest offset at which any em-dash segment of the title is a path component
-- of cwd. Checks EVERY segment (not just the last), so it works whether or not
-- the default window.title appends the app name after the folder.
on segOffset(titleText, theCwd)
  set best to 0
  set AppleScript's text item delimiters to "—"
  set segs to text items of titleText
  set AppleScript's text item delimiters to ""
  repeat with segRaw in segs
    set seg to my trimSpace(segRaw as text)
    if seg is not "" then
      set needle to "/" & seg & "/"
      if theCwd contains needle then
        set o to offset of needle in theCwd
        if o > best then set best to o
      end if
    end if
  end repeat
  return best
end segOffset

on trimSpace(s)
  repeat while s starts with " "
    set s to text 2 thru -1 of s
  end repeat
  repeat while s ends with " "
    set s to text 1 thru -2 of s
  end repeat
  return s
end trimSpace
OSA
}

focus_terminal_tab() {
  local devtty
  devtty="/dev/$(ps -o tty= -p "$pid" 2>/dev/null | tr -d ' ')"
  # Bail on empty ("/dev/") or a no-controlling-terminal tty ("/dev/??").
  case "$devtty" in "/dev/" | *\?*) return ;; esac
  osascript - "$devtty" <<'OSA' >/dev/null 2>&1
on run argv
  set theTty to item 1 of argv
  tell application "Terminal"
    repeat with w in windows
      repeat with t in tabs of w
        if tty of t is theTty then
          set selected tab of w to t
          set frontmost of w to true
          return
        end if
      end repeat
    end repeat
  end tell
end run
OSA
}

# Bring the correct app forward first - safe, needs no special permission.
open -a "$appname" 2>/dev/null

# Then attempt precise window/tab focus for hosts we support.
case "$hostapp" in
  "Visual Studio Code.app") focus_vscode_window "Code" ;;
  "Visual Studio Code - Insiders.app") focus_vscode_window "Code - Insiders" ;;
  "Cursor.app")             focus_vscode_window "Cursor" ;;
  "Windsurf.app")           focus_vscode_window "Windsurf" ;;
  "VSCodium.app")           focus_vscode_window "VSCodium" ;;
  "Terminal.app")           focus_terminal_tab ;;
  *)                        : ;;  # other hosts: app-level activation above
esac
