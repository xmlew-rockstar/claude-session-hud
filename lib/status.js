'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const P = require('./paths');
const settings = require('./settings');
const deps = require('./deps');

function mark(ok) { return ok ? '✓' : '✗'; }

function status() {
  const scriptsOk = P.SCRIPT_NAMES.every((n) => fs.existsSync(path.join(P.HOOKS_DIR, n)));
  const widgetOk = fs.existsSync(P.WIDGET_FILE);
  const plistOk = fs.existsSync(P.PLIST_FILE);
  const usagePlistOk = fs.existsSync(P.PLIST_FILE_USAGE);
  let agentLoaded = false;
  let usageAgentLoaded = false;
  try {
    const list = execSync('launchctl list', { encoding: 'utf8' });
    agentLoaded = list.includes(P.PLIST_LABEL);
    usageAgentLoaded = list.includes(P.PLIST_LABEL_USAGE);
  } catch {}

  console.log('claude-session-hud status\n');
  console.log(`  ${mark(deps.has('jq'))} jq`);
  console.log(`  ${mark(deps.has('terminal-notifier'))} terminal-notifier`);
  console.log(`  ${mark(fs.existsSync('/Applications/Übersicht.app'))} Übersicht app`);
  console.log(`  ${mark(scriptsOk)} hook scripts (${P.HOOKS_DIR})`);
  console.log(`  ${mark(widgetOk)} widget (${P.WIDGET_FILE})`);
  console.log(`  ${mark(plistOk)} launchd plist`);
  console.log(`  ${mark(agentLoaded)} idle-watch agent loaded`);
  console.log(`  ${mark(usagePlistOk)} usage-poll plist`);
  console.log(`  ${mark(usageAgentLoaded)} usage-poll agent loaded`);
  console.log(`  ${mark(settings.isInstalled())} hooks in settings.json`);
}

module.exports = { status };
