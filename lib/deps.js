'use strict';
const fs = require('fs');
const { execSync } = require('child_process');

function has(bin) {
  try { execSync(`command -v ${bin}`, { stdio: 'ignore', shell: '/bin/bash' }); return true; }
  catch { return false; }
}

function brewHasCask(name) {
  try { execSync(`brew list --cask ${name}`, { stdio: 'ignore' }); return true; }
  catch { return false; }
}

function run(cmd) {
  console.log(`  $ ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
}

function ensure() {
  if (process.platform !== 'darwin') {
    throw new Error('claude-session-hud is macOS-only (needs Übersicht, launchd, AppleScript).');
  }
  if (!has('brew')) {
    throw new Error('Homebrew is required. Install it from https://brew.sh then re-run.');
  }
  if (!has('jq')) run('brew install jq');
  if (!has('terminal-notifier')) run('brew install terminal-notifier');

  const ubersichtInstalled =
    brewHasCask('ubersicht') || fs.existsSync('/Applications/Übersicht.app');
  if (!ubersichtInstalled) run('brew install --cask ubersicht');
}

module.exports = { ensure, has };
