// Shared calculations for reports and the dashboard. Definitions (also in QUALITY_ASSURANCE.md):
//  * counted attempt  = status "pass" or "fail". Skipped, cancelled and interrupted attempts are never counted.
//  * success rate     = pass / (pass + fail), or null when there are no counted attempts.
//  * attempted mission = a mission with at least one counted attempt; successful = at least one pass.
//  * activity time    = sum of duration of counted attempts.
export const COUNTED = ['pass', 'fail'];
export const isCounted = (a) => COUNTED.includes(a.status);
export const rate = (pass, fail) => (pass + fail ? pass / (pass + fail) : null);

export function agentSummary(attempts) {
  const counted = attempts.filter(isCounted);
  const byMission = new Map();
  for (const a of counted) {
    if (!byMission.has(a.mission_id)) byMission.set(a.mission_id, []);
    byMission.get(a.mission_id).push(a);
  }
  const missions = [...byMission.entries()].map(([id, list]) => {
    list.sort((x, y) => (x.started_at || 0) - (y.started_at || 0));
    const passes = list.filter((a) => a.status === 'pass');
    const best = passes[passes.length - 1] || list[list.length - 1];
    return {
      mission_id: id, attempts: list.length, passes: passes.length, fails: list.length - passes.length,
      success: passes.length > 0, difficulty: best.difficulty, best, team: !!best.team_id,
      ms: list.reduce((s, a) => s + (a.duration_ms || 0), 0),
    };
  });
  const skippedIds = [...new Set(attempts.filter((a) => a.status === 'skipped').map((a) => a.mission_id))]
    .filter((id) => !byMission.has(id));
  const pass = counted.filter((a) => a.status === 'pass').length;
  return {
    missions, skipped: skippedIds,
    attemptedUnique: missions.length,
    successfulUnique: missions.filter((m) => m.success).length,
    totalAttempts: counted.length,
    passedAttempts: pass,
    failedAttempts: counted.length - pass,
    totalMs: counted.reduce((s, a) => s + (a.duration_ms || 0), 0),
    successRate: rate(pass, counted.length - pass),
  };
}

export function eventStats({ agents = [], sessions = [], attempts = [], teams = [], reports = [], emails = [], dailyLimit = 300, today = '' }) {
  const counted = attempts.filter(isCounted);
  const pass = counted.filter((a) => a.status === 'pass').length;
  const by = (k) => attempts.reduce((m, a) => ((m[a[k]] = (m[a[k]] || 0) + 1), m), {});
  const popular = Object.entries(counted.reduce((m, a) => ((m[a.mission_id] = (m[a.mission_id] || 0) + 1), m), {}))
    .sort((a, b) => b[1] - a[1]).map(([mission_id, attempts]) => ({ mission_id, attempts }));
  const perMission = {};
  for (const a of counted) {
    const m = (perMission[a.mission_id] ||= { pass: 0, fail: 0 });
    m[a.status]++;
  }
  const dual = counted.filter((a) => a.mission_id === 'dual');
  const sentToday = emails.filter((e) => ['accepted', 'delivered'].includes(e.status) && (e.updated_day || '') === today).length;
  const perAgentMs = {};
  for (const a of counted) perAgentMs[a.agent_key] = (perAgentMs[a.agent_key] || 0) + (a.duration_ms || 0);
  const msList = Object.values(perAgentMs);
  return {
    participants: agents.length,
    activeSessions: sessions.filter((s) => s.status === 'active').length,
    completedSessions: sessions.filter((s) => s.status === 'completed').length,
    totalAttempts: counted.length,
    passedAttempts: pass,
    failedAttempts: counted.length - pass,
    skipped: attempts.filter((a) => a.status === 'skipped').length,
    cancelled: attempts.filter((a) => a.status === 'cancelled').length,
    interrupted: attempts.filter((a) => a.status === 'interrupted').length,
    successRate: rate(pass, counted.length - pass),
    popular, perMission,
    avgActivityMs: msList.length ? Math.round(msList.reduce((a, b) => a + b, 0) / msList.length) : null,
    teamAttempts: teams.length ? attempts.filter((a) => a.team_id && isCounted(a)).length : 0,
    dual: { attempts: dual.length, passed: dual.filter((a) => a.status === 'pass').length, failed: dual.filter((a) => a.status === 'fail').length },
    reports: reports.length,
    emailQueued: emails.filter((e) => ['queued', 'sending', 'awaiting_internet', 'daily_limit'].includes(e.status)).length,
    emailAccepted: emails.filter((e) => ['accepted', 'delivered'].includes(e.status)).length,
    emailDelivered: emails.filter((e) => e.status === 'delivered').length,
    emailFailed: emails.filter((e) => ['failed', 'uncertain'].includes(e.status)).length,
    emailRemaining: Math.max(0, dailyLimit - sentToday),
    byStatus: by('status'),
  };
}
