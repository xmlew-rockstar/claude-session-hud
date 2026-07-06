#!/usr/bin/env node
'use strict';

const args = process.argv.slice(2);
const cmd = args[0];
const flags = new Set(args.slice(1));

function help() {
  console.log(`claude-session-hud - live Claude Code session widget for macOS

Usage:
  npx claude-session-hud <command>

Commands:
  install     Install the widget, hooks, and idle-watch agent
  uninstall   Remove everything this tool installed
  status      Show what's currently installed
  help        Show this help

Install flags:
  --skip-deps     Don't check/install Homebrew dependencies
  --no-activate   Don't load launchd / launch Übersicht (files only)

Uninstall flags:
  --keep-state    Keep ~/.claude/session-activity data
`);
}

try {
  switch (cmd) {
    case 'install':
      require('../lib/install').install({
        skipDeps: flags.has('--skip-deps'),
        noActivate: flags.has('--no-activate'),
      });
      break;
    case 'uninstall':
      require('../lib/uninstall').uninstall({ keepState: flags.has('--keep-state') });
      break;
    case 'status':
      require('../lib/status').status();
      break;
    case 'help':
    case '--help':
    case '-h':
    case undefined:
      help();
      break;
    default:
      console.error(`Unknown command: ${cmd}\n`);
      help();
      process.exit(1);
  }
} catch (e) {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
}
