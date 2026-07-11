// Claude Code session monitor - live desktop widget.
// __HOOKS_DIR__ is replaced with the absolute hooks dir at install time.

import { run } from "uebersicht";

export const refreshFrequency = 2000;

export const command = "/bin/bash __HOOKS_DIR__/sessions_render.sh";

export const className = `
  top: 40px;
  right: 24px;
  width: 340px;
  font-family: -apple-system, "SF Pro Text", Helvetica, sans-serif;
  color: #f5f5f7;
  background: rgba(24, 24, 27, 0.96);
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.10);
  border-radius: 16px;
  padding: 14px 16px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);

  .wrap { display: flex; align-items: stretch; gap: 0; }
  .main { flex: 1 1 auto; min-width: 0; }

  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 11px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.45);
    margin-bottom: 10px;
  }
  .attn { color: #ff9f0a; font-weight: 600; }
  .stuck { color: #ff453a; font-weight: 600; }
  .counts { white-space: nowrap; }

  .rail {
    flex: 0 0 auto;
    display: flex;
    gap: 9px;
    margin-left: 14px;
    padding-left: 14px;
    border-left: 1px solid rgba(255, 255, 255, 0.08);
  }
  .rail.stale { opacity: 0.4; }
  .bar { display: flex; flex-direction: column; align-items: center; gap: 5px; cursor: default; }
  .bar .pct {
    font-size: 9px; line-height: 1; font-weight: 600; font-variant-numeric: tabular-nums;
    text-transform: none; letter-spacing: 0;
  }
  .bar .pct.ok { color: #4cd964; }
  .bar .pct.warn { color: #ff9f0a; }
  .bar .pct.danger { color: #ff453a; }
  .bar .pct.na { color: rgba(255, 255, 255, 0.35); }
  .bar .track {
    width: 7px; flex: 1 1 auto; min-height: 48px; border-radius: 4px;
    background: rgba(255, 255, 255, 0.12); position: relative; overflow: hidden;
  }
  .bar .fill { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 4px; transition: height 0.3s ease; }
  .bar .fill.ok { background: #4cd964; }
  .bar .fill.warn { background: #ff9f0a; }
  .bar .fill.danger { background: #ff453a; }
  .bar .fill.na { background: rgba(255, 255, 255, 0.2); }
  .bar .lbl {
    position: relative;
    font-size: 9px; font-weight: 600; line-height: 1; letter-spacing: 0.02em;
    color: rgba(255, 255, 255, 0.92); text-transform: none; cursor: default;
  }
  .bar .lbl .ltip {
    position: absolute;
    bottom: 150%;
    right: 0;
    white-space: nowrap;
    text-transform: none;
    letter-spacing: 0.01em;
    font-size: 10px; font-weight: 400;
    background: rgba(0, 0, 0, 0.9);
    color: rgba(255, 255, 255, 0.92);
    padding: 4px 8px;
    border-radius: 6px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease;
    z-index: 30;
  }
  .bar .lbl:hover .ltip { opacity: 1; }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 6px;
    margin: 0 -6px;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.12s ease;
  }
  .row:first-of-type { border-top: none; }
  .row:hover { background: rgba(255, 255, 255, 0.07); }

  .dot { width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; margin-top: 4px; }
  .busy { background: #30d158; box-shadow: 0 0 8px #30d158; animation: pulse 1.4s ease-in-out infinite; }
  .idle { background: rgba(255, 255, 255, 0.28); }
  .waiting { background: #64d2ff; box-shadow: 0 0 8px #64d2ff; animation: pulse 1.8s ease-in-out infinite; }
  .needs-you { background: #ff9f0a; box-shadow: 0 0 8px #ff9f0a; animation: pulse 1s ease-in-out infinite; }
  .dot.err { background: #ff453a; box-shadow: 0 0 8px #ff453a; animation: pulse 1s ease-in-out infinite; }

  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }

  .meta { flex: 1 1 auto; min-width: 0; }
  .name {
    font-size: 13px; font-weight: 600; line-height: 1.25;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  .sub { font-size: 11px; color: rgba(255, 255, 255, 0.45); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .act { font-size: 11px; color: #64d2ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .act.warn { color: #ff9f0a; }

  .health {
    font-size: 11px; font-weight: 600; margin-top: 2px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .health.error { color: #ff453a; }
  .health.loop { color: #ff9f0a; }
  .health.stalled { color: rgba(255, 255, 255, 0.5); }

  .ctx { font-size: 11px; margin-top: 2px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ctx.ok { color: #4cd964; }
  .ctx.warn { color: #ff9f0a; font-weight: 600; }
  .ctx.danger { color: #ff453a; font-weight: 700; }
  .ctx .hint { font-weight: 700; }
  .ctx .mdl { color: rgba(255, 255, 255, 0.4); font-weight: 400; }

  .age { font-size: 11px; color: rgba(255, 255, 255, 0.4); flex: 0 0 auto; font-variant-numeric: tabular-nums; }
  .empty { font-size: 12px; color: rgba(255, 255, 255, 0.4); padding: 6px 0; }

  .gift {
    position: relative;
    cursor: pointer;
    font-size: 12px;
    margin-left: 7px;
    display: inline-block;
    transition: transform 0.12s ease;
  }
  .gift:hover { transform: scale(1.2) rotate(-8deg); }
  .gift .tip {
    position: absolute;
    top: 150%;
    left: 50%;
    transform: translateX(-50%);
    white-space: nowrap;
    text-transform: none;
    letter-spacing: 0.01em;
    background: rgba(0, 0, 0, 0.88);
    color: rgba(255, 255, 255, 0.92);
    font-size: 10px;
    padding: 3px 7px;
    border-radius: 6px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease;
    z-index: 20;
  }
  .gift:hover .tip { opacity: 1; }

  .oppanel {
    position: relative;
    margin: -2px 0 10px;
    padding: 10px 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.10);
    border-radius: 10px;
    cursor: pointer;
    text-transform: none;
    letter-spacing: normal;
  }
  .oppanel .oplabel {
    font-size: 9px; letter-spacing: 0.08em; text-transform: uppercase;
    color: rgba(255, 255, 255, 0.35); margin-bottom: 5px;
  }
  .oppanel .optitle { font-size: 12px; font-weight: 600; color: #f5f5f7; line-height: 1.3; margin-bottom: 4px; }
  .oppanel .opbody { font-size: 11px; color: rgba(255, 255, 255, 0.6); line-height: 1.45; }
  .oppanel .opmore { font-size: 9px; color: rgba(255, 255, 255, 0.28); margin-top: 7px; }
  .oppanel .opclose {
    position: absolute; top: 6px; right: 10px;
    font-size: 14px; line-height: 1; color: rgba(255, 255, 255, 0.35);
  }
  .oppanel .opclose:hover { color: rgba(255, 255, 255, 0.85); }
`;

const fmtAge = (s) => {
  if (s < 5) return "now";
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

// Context-window budget. The 1M window is the Opus 4.8 [1m] beta; the model
// string in the transcript doesn't mark the beta, so this is a fixed denominator
// (color thresholds below are absolute and independent of it).
const CONTEXT_WINDOW = 1_000_000;
const CTX_WARN = 150_000; // amber above this
const CTX_DANGER = 300_000; // red + "compact now" above this

const ctxLevel = (t) =>
  t >= CTX_DANGER ? "danger" : t >= CTX_WARN ? "warn" : "ok";

const ctxLabel = {
  ok: "Safe",
  warn: "Consider compacting",
  danger: "compact now",
};

const fmtTokens = (n) => {
  if (n < 1000) return `${n}`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}K`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
};

// "claude-opus-4-8" -> "Opus 4.8", "claude-haiku-4-5-20251001" -> "Haiku 4.5".
const fmtModel = (m) => {
  if (!m) return "";
  const parts = m.replace(/^claude-/, "").replace(/-\d{8}$/, "").split("-");
  const family = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  const ver = parts.slice(1).join(".");
  return ver ? `${family} ${ver}` : family;
};

// XM's engineering opinions, summarized from ~/OPINIONS.md. Click the gift box
// in the header to surface one at random. The selected index lives on `window`
// so it survives the 2s command refresh (render re-reads it each cycle); the
// click handler also updates the DOM directly for instant feedback.
const OPINIONS = [
  { title: "Local correctness is not global correctness",
    body: "Judge every decision against the system's invariants and existing patterns, not just whether it solves the immediate problem. A fix that works because of an adjacent behavior is unsound if that dependency is load-bearing. One canonical helper per concern - two conventions for the same thing is debt, not flexibility." },
  { title: "Quality over dev-cost; YAGNI was pre-agent",
    body: "YAGNI was built for when code was expensive to write. Agents made building and fixing cheap, so the binding constraint moved to guardrails that keep agents building sustainably. Give development cost little weight; optimize for simplicity, robustness, scalability, and long-term maintainability." },
  { title: "Depend vs rebuild: judge where the value lives",
    body: "Reuse usually wins. At partial fit, run the rubric: domain durability (depend on auth/crypto/protocols, rebuild churny marketplaces/workflows), coupling depth (depend on leaves, rebuild roots whose missing 20% turns mission-critical), and gate-ability (rebuild only where deterministic gates can verify the behavior)." },
  { title: "Fix what you see",
    body: "Unrelated lint failures, flaky tests, and clearly-off UI you pass along the way get fixed, not stepped around. Holding the quality bar is not scoped to the ticket." },
  { title: "Code documents itself; commits carry the why",
    body: "Names do the documenting; comments only for the non-obvious why. No tombstone comments - git history is the tombstone. Commits are atomic: one logical change in a working state, subject completes 'if applied, this commit will ___' without an 'and'. Stage selectively, never git add -A." },
  { title: "State-change coupling belongs in code",
    body: "'After X, also do Y' in a prompt is a bug no matter how open-ended the problem: it is coordination debt the model must hold in working memory. Wrap the follow-up inside the tool or function. Tool return values should describe what happened, never instruct what to do next." },
  { title: "Test end states, not traversal",
    body: "Assert on outcomes - DB rows, captured sends, reply text - not call counts or step ordering. When two implementations agree on your inputs but differ where you care, add another end-state test at a diverging input, not a traversal assert. Path asserts are legit only when the path itself is the contract." },
  { title: "The test pyramid is wrong for small codebases",
    body: "E2E is cheap insurance when agents write and maintain the tests. Reproduce bugs E2E as an end user would hit them before fixing; TDD for bugfixes and features. E2E's slow/flaky/expensive reputation is an underinvestment artifact from when engineer-hours were the bottleneck, not an intrinsic property." },
];

const opWin = () => (typeof window !== "undefined" ? window : {});

const syncOpinion = () => {
  const panel = document.getElementById("xm-op");
  if (!panel) return;
  const i = opWin().__xmOp;
  if (i == null) { panel.style.display = "none"; return; }
  panel.style.display = "block";
  const t = document.getElementById("xm-op-t");
  const b = document.getElementById("xm-op-b");
  if (t) t.textContent = OPINIONS[i].title;
  if (b) b.textContent = OPINIONS[i].body;
};

const pickOpinion = () => {
  const n = OPINIONS.length;
  let i = Math.floor(Math.random() * n);
  const cur = opWin().__xmOp;
  if (cur != null && n > 1) { while (i === cur) i = Math.floor(Math.random() * n); }
  opWin().__xmOp = i;
  syncOpinion();
};

const hideOpinion = () => { opWin().__xmOp = null; syncOpinion(); };

// Account-wide usage limits shown as compact vertical bars (5H / W / F).
const usageLevel = (p) => (p >= 90 ? "danger" : p >= 70 ? "warn" : "ok");

// Stuck/runaway signal (issue #6): a row can look "busy" while actually blocked
// on an API error, spinning on one tool, or hung. sessions_render.sh emits at
// most one health state per session; the icon makes the kind glanceable.
const healthIcon = { error: "⚠", loop: "↻", stalled: "◌" };

export const render = ({ output }) => {
  let data = {};
  try { data = JSON.parse(output || "{}"); } catch (e) { data = {}; }
  const sessions = Array.isArray(data) ? data : data.sessions || [];
  const usage = Array.isArray(data) ? null : data.usage || null;
  const staleUsage =
    usage && Date.now() / 1000 - (usage.updatedAt || 0) > 1800;

  const limitBars = usage
    ? [
        { label: "5H", name: "5h", d: usage.fiveHour },
        { label: "W", name: "Weekly", d: usage.weekly },
        { label: "F", name: "Weekly (Fable)", d: usage.fable },
      ]
    : [];

  const busy = sessions.filter((s) => s.status === "busy").length;
  const attn = sessions.filter((s) => s.status === "needs-you" || s.status === "waiting").length;
  const stuck = sessions.filter((s) => s.health).length;
  const shownOp = typeof window !== "undefined" ? window.__xmOp : null;

  return (
    <div className="wrap">
      <div className="main">
      <div className="hdr">
        <span>
          Claude Sessions
          <span className="gift" onClick={pickOpinion}>
            🎁<span className="tip">XM's opinions</span>
          </span>
        </span>
        <span className="counts">
          {attn > 0 && <span className="attn">{attn} need you · </span>}
          {stuck > 0 && <span className="stuck">{stuck} stuck · </span>}
          {busy} busy · {sessions.length} live
        </span>
      </div>
      <div
        id="xm-op"
        className="oppanel"
        style={{ display: shownOp != null ? "block" : "none" }}
        onClick={pickOpinion}
      >
        <div className="opclose" onClick={(e) => { e.stopPropagation(); hideOpinion(); }}>×</div>
        <div className="oplabel">XM's opinions</div>
        <div id="xm-op-t" className="optitle">{shownOp != null ? OPINIONS[shownOp].title : ""}</div>
        <div id="xm-op-b" className="opbody">{shownOp != null ? OPINIONS[shownOp].body : ""}</div>
        <div className="opmore">click for another · × to dismiss</div>
      </div>
      {sessions.length === 0 && <div className="empty">No live sessions</div>}
      {sessions.map((s) => (
        <div
          className="row"
          key={s.pid}
          title={`Focus VS Code window for ${s.project}`}
          onClick={() => run(`__HOOKS_DIR__/focus_session.sh '${s.sessionId}'`)}
        >
          <div className={`dot ${s.status}${s.health && s.health.state === "error" ? " err" : ""}`} />
          <div className="meta">
            <div className="name">{s.title || s.name}</div>
            <div className="sub">{s.name} · {s.status}</div>
            {s.health && (
              <div className={`health ${s.health.state}`}>
                {healthIcon[s.health.state] || "⚠"} {s.health.detail}
              </div>
            )}
            {s.activity && (
              <div className={`act ${s.status === "needs-you" ? "warn" : ""}`}>
                {s.status === "needs-you" ? "⏸ " : "→ "}{s.activity}
              </div>
            )}
            {s.contextTokens > 0 && (
              <div className={`ctx ${ctxLevel(s.contextTokens)}`}>
                {s.model && <span className="mdl">{fmtModel(s.model)} · </span>}
                {fmtTokens(s.contextTokens)} / {fmtTokens(CONTEXT_WINDOW)}
                <span className="hint"> · {ctxLabel[ctxLevel(s.contextTokens)]}</span>
              </div>
            )}
          </div>
          <div className="age">{fmtAge(s.age)}</div>
        </div>
      ))}
      </div>
      {usage && (
        <div className={`rail ${staleUsage ? "stale" : ""}`}>
          {limitBars.map((L) => {
            const p = L.d && typeof L.d.pct === "number" ? L.d.pct : null;
            const lvl = p == null ? "na" : usageLevel(p);
            return (
              <div className="bar" key={L.label}>
                <div className={`pct ${lvl}`}>{p == null ? "-" : p + "%"}</div>
                <div className="track">
                  <div className={`fill ${lvl}`} style={{ height: (p || 0) + "%" }} />
                </div>
                <div className="lbl">
                  {L.label}
                  <span className="ltip">
                    {`${L.name} usage${p == null ? "" : `: ${p}%`}${L.d && L.d.reset ? ` · resets ${L.d.reset}` : ""}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
