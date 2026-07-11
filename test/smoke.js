'use strict';
// Smoke test: exercises the settings merge and a full install/uninstall
// against a throwaway HOME so it never touches the real ~/.claude.
// Run: node test/smoke.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync, spawn } = require('child_process');

const PKG_ROOT = path.join(__dirname, '..');
let pass = 0;
function ok(name) { console.log(`  ✓ ${name}`); pass++; }

// Fresh temp HOME per run.
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'csh-'));
function freshModules() {
  // Re-require with the temp HOME picked up by paths.js.
  for (const k of Object.keys(require.cache)) {
    if (k.includes(path.join(PKG_ROOT, 'lib'))) delete require.cache[k];
  }
}

process.env.HOME = tmpHome;
freshModules();
const P = require('../lib/paths');
const settings = require('../lib/settings');

console.log(`temp HOME: ${tmpHome}\n`);

// --- settings merge: preserves a pre-existing unrelated hook ---
console.log('settings merge:');
fs.mkdirSync(P.CLAUDE_DIR, { recursive: true });
const userHook = {
  hooks: {
    Stop: [{ hooks: [{ type: 'command', command: '/usr/bin/true' }] }],
  },
  someOtherKey: 42,
};
fs.writeFileSync(P.SETTINGS, JSON.stringify(userHook, null, 2));

settings.install();
let s = JSON.parse(fs.readFileSync(P.SETTINGS, 'utf8'));
assert.strictEqual(s.someOtherKey, 42, 'unrelated keys preserved');
ok('unrelated top-level keys preserved');
const stopCmds = s.hooks.Stop.flatMap((g) => g.hooks.map((h) => h.command));
assert(stopCmds.includes('/usr/bin/true'), 'user Stop hook preserved');
ok('pre-existing user Stop hook preserved');
assert(stopCmds.some((c) => c.includes('session_activity.sh')), 'our Stop hook added');
ok('our Stop hook added alongside');
assert(s.hooks.Notification && s.hooks.PreToolUse && s.hooks.UserPromptSubmit && s.hooks.SessionEnd, 'all events present');
ok('all five hook events present');

// --- idempotency: install twice, no duplicates ---
settings.install();
s = JSON.parse(fs.readFileSync(P.SETTINGS, 'utf8'));
const activityCount = JSON.stringify(s).split('session_activity.sh').length - 1;
assert.strictEqual(activityCount, 5, `expected 5 activity refs, got ${activityCount}`);
ok('re-install is idempotent (no duplicate hooks)');

// --- uninstall: our hooks gone, user hook stays ---
settings.uninstall();
s = JSON.parse(fs.readFileSync(P.SETTINGS, 'utf8'));
assert(!JSON.stringify(s).includes('session_activity.sh'), 'our hooks removed');
assert(!JSON.stringify(s).includes('notify.sh'), 'notify removed');
ok('uninstall removes all our hooks');
assert(s.hooks.Stop.flatMap((g) => g.hooks.map((h) => h.command)).includes('/usr/bin/true'), 'user hook survives');
ok('user hook survives uninstall');
assert.strictEqual(s.someOtherKey, 42);
ok('unrelated keys survive uninstall');

// --- full install to files (skip deps + activation) ---
console.log('\nfile install (--skip-deps --no-activate):');
execFileSync('node', [path.join(PKG_ROOT, 'bin', 'cli.js'), 'install', '--skip-deps', '--no-activate'],
  { env: { ...process.env, HOME: tmpHome }, stdio: 'ignore' });
for (const n of P.SCRIPT_NAMES) {
  assert(fs.existsSync(path.join(P.HOOKS_DIR, n)), `${n} installed`);
  const mode = fs.statSync(path.join(P.HOOKS_DIR, n)).mode & 0o111;
  assert(mode, `${n} is executable`);
}
ok('all hook scripts installed + executable');
const widget = fs.readFileSync(P.WIDGET_FILE, 'utf8');
assert(!widget.includes('__HOOKS_DIR__'), 'widget placeholder replaced');
assert(widget.includes(P.HOOKS_DIR), 'widget has real hooks dir');
ok('widget rendered with real paths');
const plist = fs.readFileSync(P.PLIST_FILE, 'utf8');
assert(!plist.includes('__IDLE_SCRIPT__') && plist.includes(P.HOOKS_DIR), 'plist rendered');
ok('launchd plist rendered with real paths');
const usagePlist = fs.readFileSync(P.PLIST_FILE_USAGE, 'utf8');
assert(!usagePlist.includes('__USAGE_SCRIPT__') && !usagePlist.includes('__PLIST_LABEL__'), 'usage plist placeholders replaced');
assert(usagePlist.includes(path.join(P.HOOKS_DIR, 'usage_poll.sh')) && usagePlist.includes(P.PLIST_LABEL_USAGE), 'usage plist has real paths');
ok('usage-poll plist rendered with real paths');

// --- sessions_render resolves title + context for a project path with a dot ---
// Regression: the transcript was located by re-encoding cwd with only '/'->'-',
// so any cwd containing a '.' pointed at the wrong project dir and the row lost
// both its title and context-usage. Locating by unique sessionId fixes it.
console.log('\nsessions_render (dotted project path):');
const reg = path.join(P.CLAUDE_DIR, 'sessions');
fs.mkdirSync(reg, { recursive: true });
const sid = '11111111-2222-3333-4444-555555555555';
// Claude Code maps both '/' and '.' to '-', so /tmp/my.proj -> -tmp-my-proj.
const projDir = path.join(P.CLAUDE_DIR, 'projects', '-tmp-my-proj');
fs.mkdirSync(projDir, { recursive: true });
fs.writeFileSync(path.join(projDir, `${sid}.jsonl`),
  '{"type":"ai-title","aiTitle":"Dotted path title"}\n' +
  '{"type":"assistant","isSidechain":false,"message":{"model":"claude-opus-4-8",' +
  '"usage":{"input_tokens":1000,"cache_creation_input_tokens":2000,"cache_read_input_tokens":50000}}}\n');
const sleeper = spawn('sleep', ['30']);
fs.writeFileSync(path.join(reg, `${sleeper.pid}.json`), JSON.stringify({
  pid: sleeper.pid, sessionId: sid, cwd: '/tmp/my.proj',
  name: 'reprosession', status: 'busy', updatedAt: Date.now(),
}));
const rendered = JSON.parse(execFileSync('bash', [path.join(PKG_ROOT, 'scripts', 'sessions_render.sh')],
  { env: { ...process.env, HOME: tmpHome }, encoding: 'utf8' }));
sleeper.kill();
const dotted = rendered.sessions.find((x) => x.sessionId === sid);
assert(dotted, 'dotted-cwd session is present in render output');
assert.strictEqual(dotted.title, 'Dotted path title', `title resolved (got '${dotted && dotted.title}')`);
assert.strictEqual(dotted.contextTokens, 53000, `context resolved (got ${dotted && dotted.contextTokens})`);
ok('sessions_render resolves title + context for a dotted project path');
fs.rmSync(path.join(reg, `${sleeper.pid}.json`));

// --- sessions_render surfaces stuck/runaway health signals (issue #6) ---
console.log('\nsessions_render (health signals):');
const usageLine = '{"type":"assistant","isSidechain":false,"message":{"model":"claude-opus-4-8",'
  + '"usage":{"input_tokens":100,"cache_creation_input_tokens":0,"cache_read_input_tokens":0}}}\n';
const toolLine = (cmd) => '{"type":"assistant","isSidechain":false,"message":{"content":'
  + `[{"type":"tool_use","name":"Bash","input":{"command":${JSON.stringify(cmd)}}}]}}\n`;
const healthProj = path.join(P.CLAUDE_DIR, 'projects', 'health-proj');
fs.mkdirSync(healthProj, { recursive: true });

// error: last assistant line is an API-error message, even though status=idle.
const errSid = 'aaaa1111-2222-3333-4444-555555555555';
fs.writeFileSync(path.join(healthProj, `${errSid}.jsonl`), usageLine
  + '{"type":"assistant","isApiErrorMessage":true,"message":{"content":'
  + '[{"type":"text","text":"You have hit your session limit - resets 3pm"}]}}\n');
// loop: the last 5 tool calls are identical, status=busy.
const loopSid = 'bbbb1111-2222-3333-4444-555555555555';
fs.writeFileSync(path.join(healthProj, `${loopSid}.jsonl`),
  usageLine + toolLine('npm test').repeat(5));

const errSleeper = spawn('sleep', ['30']);
const loopSleeper = spawn('sleep', ['30']);
fs.writeFileSync(path.join(reg, `${errSleeper.pid}.json`), JSON.stringify({
  pid: errSleeper.pid, sessionId: errSid, cwd: '/w/err', name: 'err', status: 'idle', updatedAt: Date.now(),
}));
fs.writeFileSync(path.join(reg, `${loopSleeper.pid}.json`), JSON.stringify({
  pid: loopSleeper.pid, sessionId: loopSid, cwd: '/w/loop', name: 'loop', status: 'busy', updatedAt: Date.now(),
}));
const health = JSON.parse(execFileSync('bash', [path.join(PKG_ROOT, 'scripts', 'sessions_render.sh')],
  { env: { ...process.env, HOME: tmpHome }, encoding: 'utf8' }));
errSleeper.kill();
loopSleeper.kill();
const errSess = health.sessions.find((x) => x.sessionId === errSid);
const loopSess = health.sessions.find((x) => x.sessionId === loopSid);
assert(errSess && errSess.health && errSess.health.state === 'error',
  `error health flagged (got ${JSON.stringify(errSess && errSess.health)})`);
ok('flags an API-error session (rate limited) regardless of status');
assert(loopSess && loopSess.health && loopSess.health.state === 'loop',
  `loop health flagged (got ${JSON.stringify(loopSess && loopSess.health)})`);
ok('flags a session repeating the same tool call as a loop');
fs.rmSync(path.join(reg, `${errSleeper.pid}.json`));
fs.rmSync(path.join(reg, `${loopSleeper.pid}.json`));

// --- uninstall clears files ---
execFileSync('node', [path.join(PKG_ROOT, 'bin', 'cli.js'), 'uninstall'],
  { env: { ...process.env, HOME: tmpHome }, stdio: 'ignore' });
assert(!fs.existsSync(P.WIDGET_FILE), 'widget removed');
assert(!fs.existsSync(P.PLIST_FILE), 'plist removed');
assert(!fs.existsSync(P.PLIST_FILE_USAGE), 'usage plist removed');
assert(!fs.existsSync(path.join(P.HOOKS_DIR, 'notify.sh')), 'scripts removed');
ok('uninstall clears installed files');

fs.rmSync(tmpHome, { recursive: true, force: true });
console.log(`\n${pass} checks passed.`);
