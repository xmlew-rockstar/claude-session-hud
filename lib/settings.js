'use strict';
const fs = require('fs');
const { SETTINGS } = require('./paths');

// Hook commands this tool owns. Identified by these path fragments so we can
// add/remove them without touching the user's other hooks.
const ACTIVITY = '$HOME/.claude/hooks/session_activity.sh';
const NOTIFY = '$HOME/.claude/hooks/notify.sh';
const OUR_MARKERS = [
  '/.claude/hooks/session_activity.sh',
  '/.claude/hooks/notify.sh',
];

const cmd = (c) => ({ type: 'command', command: c });

// Each entry adds ONE dedicated group to that event, so ours never mixes with
// the user's groups (and uninstall can pull them cleanly).
const SPECS = [
  { event: 'UserPromptSubmit', group: { hooks: [cmd(ACTIVITY)] } },
  { event: 'PreToolUse', group: { matcher: '', hooks: [cmd(ACTIVITY)] } },
  { event: 'Stop', group: { hooks: [cmd(ACTIVITY)] } },
  { event: 'SessionEnd', group: { hooks: [cmd(ACTIVITY)] } },
  { event: 'Notification', group: { matcher: '', hooks: [cmd(NOTIFY), cmd(ACTIVITY)] } },
];

function isOurCommand(c) {
  return OUR_MARKERS.some((m) => (c || '').includes(m));
}

function read() {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw new Error(`Could not parse ${SETTINGS}: ${e.message}`);
  }
}

function backup() {
  if (!fs.existsSync(SETTINGS)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = `${SETTINGS}.bak-${stamp}`;
  fs.copyFileSync(SETTINGS, dest);
  return dest;
}

function write(settings) {
  const dir = require('path').dirname(SETTINGS);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');
}

// Strip every hook command this tool owns, then prune emptied groups/events.
function removeOurs(settings) {
  if (!settings.hooks) return settings;
  for (const event of Object.keys(settings.hooks)) {
    let groups = settings.hooks[event];
    if (!Array.isArray(groups)) continue;
    for (const g of groups) {
      if (Array.isArray(g.hooks)) g.hooks = g.hooks.filter((h) => !isOurCommand(h.command));
    }
    groups = groups.filter((g) => !Array.isArray(g.hooks) || g.hooks.length > 0);
    if (groups.length) settings.hooks[event] = groups;
    else delete settings.hooks[event];
  }
  if (settings.hooks && Object.keys(settings.hooks).length === 0) delete settings.hooks;
  return settings;
}

function addOurs(settings) {
  settings.hooks = settings.hooks || {};
  for (const spec of SPECS) {
    settings.hooks[spec.event] = settings.hooks[spec.event] || [];
    settings.hooks[spec.event].push(JSON.parse(JSON.stringify(spec.group)));
  }
  return settings;
}

function install() {
  const bak = backup();
  const settings = read();
  removeOurs(settings); // idempotent: clear any prior install first
  addOurs(settings);
  write(settings);
  return bak;
}

function uninstall() {
  if (!fs.existsSync(SETTINGS)) return null;
  const bak = backup();
  const settings = read();
  removeOurs(settings);
  write(settings);
  return bak;
}

function isInstalled() {
  const settings = read();
  const events = settings.hooks || {};
  for (const groups of Object.values(events)) {
    if (!Array.isArray(groups)) continue;
    for (const g of groups) {
      if (Array.isArray(g.hooks) && g.hooks.some((h) => isOurCommand(h.command))) return true;
    }
  }
  return false;
}

module.exports = { install, uninstall, isInstalled };
