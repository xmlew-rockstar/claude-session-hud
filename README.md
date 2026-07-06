# claude-session-hud

A live macOS desktop widget for [Claude Code](https://claude.com/claude-code) sessions.
It shows every running session across all your projects - status, the step it's
currently on, and time since last activity - and lets you **click a session to
focus its VS Code window**. It also pings you when a session goes idle waiting on you.

Built on [Übersicht](https://tracesof.net/uebersicht/) and Claude Code hooks.

## What you get

- **Live session list** - name/title, project, and `busy` / `idle` / `waiting` / `needs-you` state, refreshing every 2s.
- **Current activity** - "→ Bash: git status", "→ Editing settings.json", "⏸ awaiting permission".
- **Click to focus** - clicking a row raises the VS Code window whose workspace is the deepest ancestor of that session's folder (works with monorepo-parent windows).
- **Idle notifications** - a desktop notification when a session has been waiting on you for more than 60s.
- **Notification hook** - desktop notifications for Claude Code's own notification events.

## Requirements

- **macOS** (uses Übersicht, `launchd`, AppleScript - not portable to Linux/Windows)
- [Homebrew](https://brew.sh)
- Claude Code
- VS Code (only for the click-to-focus feature)

The installer will `brew install` `jq`, `terminal-notifier`, and the `ubersicht` cask if missing.

## Install

```sh
npx claude-session-hud install
```

Then grant **Übersicht** two permissions (the installer opens the panes for you):

1. **Screen Recording** - so the widget can draw on the desktop
2. **Accessibility** - so clicking a session can focus its VS Code window

Quit and reopen Übersicht (menu-bar icon → Quit) to apply the grants.

## Commands

```sh
npx claude-session-hud install      # install everything
npx claude-session-hud status       # show what's installed
npx claude-session-hud uninstall    # remove everything it installed

# install flags
npx claude-session-hud install --skip-deps     # skip Homebrew checks
npx claude-session-hud install --no-activate    # write files only, don't load launchd / open Übersicht
```

## What it installs

| Path | What |
|------|------|
| `~/.claude/hooks/*.sh` | 5 hook/render scripts |
| `~/Library/Application Support/Übersicht/widgets/claude-sessions.jsx` | the widget |
| `~/Library/LaunchAgents/com.claudecode.idlewatch.plist` | idle-watch agent (polls every 20s) |
| `~/.claude/settings.json` | adds hooks (backed up first; your other hooks are left untouched) |

`uninstall` reverses all of it and restores nothing else.

## How it works (and the caveat)

Claude Code maintains an internal registry at `~/.claude/sessions/` (one file per
running session, with `status`, `name`, `cwd`, `pid`) and writes an `ai-title`
into each session transcript. The widget reads those directly for status and
title. Activity ("what step") comes from Claude Code **hooks** this tool adds to
`settings.json`.

> **Best-effort caveat:** the registry and transcript formats are Claude Code
> internals with no stable contract. A future Claude Code update could change a
> field name and break the status/title parts of the widget. The hook-driven
> parts (activity, notifications) are on documented APIs and are durable.

## Limitations

- Click-to-focus raises the **window**, not a specific terminal tab. Sessions sharing a folder share a window. (Terminal-tab focus is not reliably achievable from outside VS Code.)
- `needs-you` is driven by permission-prompt notifications; if you run with permission prompts suppressed, `waiting` (from the registry) is the reliable "blocked on you" signal.

## License

MIT
