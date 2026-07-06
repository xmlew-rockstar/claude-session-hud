// Claude Code session monitor - live desktop widget.
// __HOOKS_DIR__ is replaced with the absolute hooks dir at install time.

import { run } from "uebersicht";

export const refreshFrequency = 2000;

export const command = "/bin/bash __HOOKS_DIR__/sessions_render.sh";

export const className = `
  top: 40px;
  right: 24px;
  width: 300px;
  font-family: -apple-system, "SF Pro Text", Helvetica, sans-serif;
  color: #f5f5f7;
  background: rgba(24, 24, 27, 0.96);
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.10);
  border-radius: 16px;
  padding: 14px 16px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);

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

  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }

  .meta { flex: 1 1 auto; min-width: 0; }
  .name {
    font-size: 13px; font-weight: 600; line-height: 1.25;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  .sub { font-size: 11px; color: rgba(255, 255, 255, 0.45); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .act { font-size: 11px; color: #64d2ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .act.warn { color: #ff9f0a; }

  .age { font-size: 11px; color: rgba(255, 255, 255, 0.4); flex: 0 0 auto; font-variant-numeric: tabular-nums; }
  .empty { font-size: 12px; color: rgba(255, 255, 255, 0.4); padding: 6px 0; }
`;

const fmtAge = (s) => {
  if (s < 5) return "now";
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

export const render = ({ output }) => {
  let sessions = [];
  try { sessions = JSON.parse(output || "[]"); } catch (e) { sessions = []; }

  const busy = sessions.filter((s) => s.status === "busy").length;
  const attn = sessions.filter((s) => s.status === "needs-you" || s.status === "waiting").length;

  return (
    <div>
      <div className="hdr">
        <span>Claude Sessions</span>
        <span>
          {attn > 0 && <span className="attn">{attn} need you · </span>}{busy} busy · {sessions.length} live
        </span>
      </div>
      {sessions.length === 0 && <div className="empty">No live sessions</div>}
      {sessions.map((s) => (
        <div
          className="row"
          key={s.pid}
          title={`Focus VS Code window for ${s.project}`}
          onClick={() => run(`__HOOKS_DIR__/focus_session.sh '${s.sessionId}'`)}
        >
          <div className={`dot ${s.status}`} />
          <div className="meta">
            <div className="name">{s.title || s.name}</div>
            <div className="sub">{s.name} · {s.status}</div>
            {s.activity && (
              <div className={`act ${s.status === "needs-you" ? "warn" : ""}`}>
                {s.status === "needs-you" ? "⏸ " : "→ "}{s.activity}
              </div>
            )}
          </div>
          <div className="age">{fmtAge(s.age)}</div>
        </div>
      ))}
    </div>
  );
};
