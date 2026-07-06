'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const P = require('./paths');
const settings = require('./settings');

function rm(p) { try { fs.rmSync(p, { force: true }); } catch {} }

function uninstall(opts = {}) {
  console.log('• Unloading & removing launchd agent...');
  try { execSync(`launchctl unload "${P.PLIST_FILE}" 2>/dev/null`); } catch {}
  rm(P.PLIST_FILE);

  console.log('• Removing Übersicht widget...');
  rm(P.WIDGET_FILE);
  try { execSync(`osascript -e 'tell application "Übersicht" to refresh' 2>/dev/null`); } catch {}

  console.log('• Removing hook scripts...');
  for (const name of P.SCRIPT_NAMES) rm(path.join(P.HOOKS_DIR, name));
  rm(path.join(P.HOOKS_DIR, '.idle_notified'));
  rm(P.ERR_LOG);

  console.log('• Removing our hooks from settings.json...');
  const bak = settings.uninstall();
  if (bak) console.log(`  (backed up settings.json -> ${bak})`);

  if (!opts.keepState) {
    console.log('• Removing session-activity state...');
    rm(path.join(P.CLAUDE_DIR, 'session-activity'));
  }

  console.log('\n✅ Uninstalled. (Homebrew deps left in place - remove with `brew uninstall` if you want.)');
}

module.exports = { uninstall };
