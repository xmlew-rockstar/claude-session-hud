'use strict';
const os = require('os');
const path = require('path');

const HOME = process.env.HOME || os.homedir();
const CLAUDE_DIR = path.join(HOME, '.claude');
const HOOKS_DIR = path.join(CLAUDE_DIR, 'hooks');
const SETTINGS = path.join(CLAUDE_DIR, 'settings.json');
const WIDGET_DIR = path.join(HOME, 'Library', 'Application Support', 'Übersicht', 'widgets');
const WIDGET_FILE = path.join(WIDGET_DIR, 'claude-sessions.jsx');
const LAUNCH_AGENTS = path.join(HOME, 'Library', 'LaunchAgents');
const PLIST_LABEL = 'com.claudecode.idlewatch';
const PLIST_FILE = path.join(LAUNCH_AGENTS, PLIST_LABEL + '.plist');
const ERR_LOG = path.join(HOOKS_DIR, 'idlewatch.err.log');

// Package root (one level up from lib/).
const PKG_ROOT = path.join(__dirname, '..');
const SRC_SCRIPTS = path.join(PKG_ROOT, 'scripts');
const SRC_WIDGET = path.join(PKG_ROOT, 'widget', 'claude-sessions.jsx');
const SRC_PLIST = path.join(PKG_ROOT, 'templates', 'idlewatch.plist');

const SCRIPT_NAMES = [
  'notify.sh',
  'session_activity.sh',
  'sessions_render.sh',
  'idle_watch.sh',
  'focus_session.sh',
];

module.exports = {
  HOME, CLAUDE_DIR, HOOKS_DIR, SETTINGS,
  WIDGET_DIR, WIDGET_FILE,
  LAUNCH_AGENTS, PLIST_LABEL, PLIST_FILE, ERR_LOG,
  PKG_ROOT, SRC_SCRIPTS, SRC_WIDGET, SRC_PLIST, SCRIPT_NAMES,
};
