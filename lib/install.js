'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const P = require('./paths');
const deps = require('./deps');
const settings = require('./settings');

function copyScripts() {
  fs.mkdirSync(P.HOOKS_DIR, { recursive: true });
  for (const name of P.SCRIPT_NAMES) {
    const dest = path.join(P.HOOKS_DIR, name);
    fs.copyFileSync(path.join(P.SRC_SCRIPTS, name), dest);
    fs.chmodSync(dest, 0o755);
  }
}

function renderWidget() {
  fs.mkdirSync(P.WIDGET_DIR, { recursive: true });
  const tpl = fs.readFileSync(P.SRC_WIDGET, 'utf8');
  fs.writeFileSync(P.WIDGET_FILE, tpl.split('__HOOKS_DIR__').join(P.HOOKS_DIR));
}

function renderPlist() {
  fs.mkdirSync(P.LAUNCH_AGENTS, { recursive: true });
  const tpl = fs.readFileSync(P.SRC_PLIST, 'utf8');
  const out = tpl
    .split('__PLIST_LABEL__').join(P.PLIST_LABEL)
    .split('__IDLE_SCRIPT__').join(path.join(P.HOOKS_DIR, 'idle_watch.sh'))
    .split('__ERR_LOG__').join(P.ERR_LOG);
  fs.writeFileSync(P.PLIST_FILE, out);
}

function renderUsagePlist() {
  fs.mkdirSync(P.LAUNCH_AGENTS, { recursive: true });
  fs.mkdirSync(P.HUD_DIR, { recursive: true });
  const tpl = fs.readFileSync(P.SRC_PLIST_USAGE, 'utf8');
  const out = tpl
    .split('__PLIST_LABEL__').join(P.PLIST_LABEL_USAGE)
    .split('__USAGE_SCRIPT__').join(path.join(P.HOOKS_DIR, 'usage_poll.sh'))
    .split('__ERR_LOG__').join(P.ERR_LOG_USAGE);
  fs.writeFileSync(P.PLIST_FILE_USAGE, out);
}

function activate() {
  for (const plist of [P.PLIST_FILE, P.PLIST_FILE_USAGE]) {
    try { execSync(`launchctl unload "${plist}" 2>/dev/null`); } catch {}
    execSync(`launchctl load "${plist}"`);
  }
  try { execSync('open -a "Übersicht"'); } catch {}
  try { execSync(`osascript -e 'tell application "Übersicht" to refresh' 2>/dev/null`); } catch {}
}

function openPermissionPanes() {
  const panes = [
    'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
  ];
  for (const p of panes) { try { execSync(`open "${p}"`); } catch {} }
}

function install(opts = {}) {
  if (!opts.skipDeps) { console.log('• Checking dependencies (jq, terminal-notifier, Übersicht)...'); deps.ensure(); }
  console.log('• Installing hook scripts...'); copyScripts();
  console.log('• Installing Übersicht widget...'); renderWidget();
  console.log('• Installing idle-watch launchd agent...'); renderPlist();
  console.log('• Installing usage-poll launchd agent...'); renderUsagePlist();
  console.log('• Merging Claude Code hooks into settings.json...');
  const bak = settings.install();
  if (bak) console.log(`  (backed up settings.json -> ${bak})`);

  if (!opts.noActivate) {
    console.log('• Activating (launchd + Übersicht)...'); activate();
    console.log('• Opening permission panes...'); openPermissionPanes();
  }

  console.log('\n✅ Installed.');
  console.log('\nOne-time manual step - grant Übersicht two permissions:');
  console.log('  1. Screen Recording  (so the widget draws on the desktop)');
  console.log('  2. Accessibility     (so clicking a session focuses its VS Code window)');
  console.log('Then quit & reopen Übersicht (menu-bar icon → Quit) to apply.\n');
  console.log('Note: this reads Claude Code\'s internal session registry (best-effort).');
}

module.exports = { install };
