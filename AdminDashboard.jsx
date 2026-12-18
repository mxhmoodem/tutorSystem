// ══════════════════════════════════════════════════════════════
//  All Aces — Admin Dashboard  (Centre overview · triage layout)
// ══════════════════════════════════════════════════════════════

// Mock data (atRiskStudents, revenueData, recentActivity) lives in
// mocks/adminDashboard.mock.jsx, loaded before this file in index.html.
//
// Layout follows the dashboard triage order: hero (title + alerts + KPI
// band) → setup prompt → today → trends → preview lists. Presentation
// only — every value keeps the source it already had; blocks with no
// source yet render an empty/TODO state rather than inventing data.
// Quick actions were removed by request; "Send announcement" (the one
// action with no page of its own) lives in the hero instead.
//
// The hero is a dark "ink" panel with a soft glow in the live accent
// (DS.accent is admin-themeable, so the glow re-themes with the centre
// brand). KPIs render inside it as a hairline-divided stat band instead
// of a row of boxed cards.

// ── Centre-wide flag thresholds (shared with the at-risk logic) ──
// Reuse these if equivalent constants appear elsewhere later.
const ADMIN_ABSENCE_STREAK = 3;
const ADMIN_COMPLETION_MIN = 50;
const ADMIN_SCORE_DROP     = 10;

// Subject → dot colour for session / class items. Local helper following
// the existing per-file convention (AdminPages.jsx / TeacherPages.jsx) —
// there is no shared exported subjectColor.
const adminSubjectColor = (name = '') => {
  const map = {
    'Mathematics': DS.accent, 'GCSE Mathematics': DS.accent, 'A-Level Maths': '#7C3AED',
    'English Literature': '#D97706', 'English': '#D97706',
    'Science': '#0891B2', 'Chemistry': '#0D9488', 'Physics': '#0D9488',
    'History': '#DC2626', 'Biology': '#16A34A',
  };
  if (map[name]) return map[name];
  const pool = ['#4F46E5', '#0891B2', '#0D9488', '#D97706', '#DC2626', '#7C3AED'];
  let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
};

// The centre name/identity now comes from centreMetrics.getActiveCentre()
// (single source of truth) — no per-screen "demo centre" literal.

// Dark-hero primitives (HERO_TXT, heroSurface, HeroGhostBtn, HoverRow) come
// from shared.jsx — shared with the teacher dashboard.

// One alert chip in the hero footer — translucent pill, tone shows only on
// the icon so the strip stays calm. Only rendered when its count > 0.
const HeroAlertChip = ({ tone, icon, text, cta, onClick }) => {
  const iconColor = tone === 'danger' ? '#FCA5A5' : '#FCD34D';
  const [hov, setHov] = React.useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 9,
        padding: '8px 14px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
        background: hov ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.06)',
        border: '1px solid rgba(255,255,255,0.13)',
        transition: 'background 0.12s', maxWidth: '100%',
      }}
    >
      <span style={{ display: 'flex', color: iconColor, flexShrink: 0 }}><Icon name={icon} size={14} /></span>
      <span style={{ fontSize: 12.5, color: HERO_TXT.soft, minWidth: 0 }}>{text}</span>
      <span style={{
        fontSize: 12, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap',
        display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0,
      }}>
        {cta} <Icon name="chevron_r" size={12} />
      </span>
    </button>
  );
};

// KPI stat band inside the hero: hairline-divided columns, caps overline
// labels, tabular figures. The -1px margin inside an overflow-hidden wrapper
// hides the first column's divider on every wrapped row.
const HeroStatBand = ({ stats }) => (
  <div style={{ overflow: 'hidden', borderTop: `1px solid ${HERO_TXT.hairline}`, marginTop: 22, paddingTop: 20 }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', rowGap: 18, marginLeft: -1 }}>
      {stats.map(k => (
        <div key={k.label} style={{ borderLeft: `1px solid ${HERO_TXT.hairline}`, padding: '2px 18px', minWidth: 0 }}>
          <div style={{
            fontSize: 11, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase',
            color: HERO_TXT.faint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>{k.label}</div>
          <div style={{
            fontSize: 27, fontWeight: 700, color: '#fff', letterSpacing: '-0.6px',
            lineHeight: 1.15, marginTop: 7, fontVariantNumeric: 'tabular-nums',
          }}>{k.value}</div>
          <div style={{
            fontSize: 12, color: HERO_TXT.faint, marginTop: 4,
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>{k.sub}</div>
        </div>
      ))}
    </div>
  </div>
);

// ── Small presentational subcomponents (light surfaces) ─────────

// "See all →" footer link used at the foot of every preview list.
const SeeAll = ({ label = 'See all', onClick }) => {
  const [hov, setHov] = React.useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, width: '100%',
        padding: '10px 16px', border: 'none', borderTop: `1px solid ${DS.border}`,
        background: hov ? DS.surface : 'transparent', cursor: 'pointer',
        fontSize: 12.5, fontWeight: 500, color: DS.accent, transition: 'background 0.12s',
      }}
    >
      {label} <Icon name="chevron_r" size={13} />
    </button>
  );
};

// Compact session row for "Today's schedule" — time in tabular figures, a
// slim subject bar instead of a dot, status as a soft StatusPill.
const AdminSessionRow = ({ s, last, onClick, pad }) => {
  const status = s.status === 'no_teacher'
    ? <StatusPill tone="warning">No teacher</StatusPill>
    : s.status === 'done'
      ? <StatusPill tone="positive">Attendance taken</StatusPill>
      : <StatusPill tone="neutral">Upcoming</StatusPill>;
  return (
    <HoverRow onClick={onClick} last={last} pad={pad}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: DS.muted, width: 44, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{s.time}</span>
      <span style={{ width: 3, height: 26, borderRadius: 2, background: adminSubjectColor(s.subject), flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: DS.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.subject}</div>
        <div style={{ fontSize: 12, color: DS.muted, marginTop: 1 }}>{s.teacher || 'Unassigned'} · {s.room}</div>
      </div>
      {status}
    </HoverRow>
  );
};

// ── Mini month calendar for the schedule card ───────────────────────────────
// Square day grid: today gets an accent ring, the selected day an accent fill,
// and any day with sessions a small dot. The month is navigable; picking a day
// switches the schedule shown beside it. Monday-first to match UK timetables.
const adminIsoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const CAL_DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CalDay = ({ label, iso, isSel, isToday, has, onSelect }) => {
  const [hov, setHov] = React.useState(false);
  return (
    <button
      onClick={() => onSelect(iso)}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        position: 'relative', width: '100%', height: '100%', border: 'none', padding: 0,
        borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontVariantNumeric: 'tabular-nums',
        fontWeight: isSel || isToday ? 700 : 500,
        background: isSel ? DS.accent : hov ? DS.surface : 'transparent',
        color: isSel ? '#fff' : isToday ? DS.accent : DS.text,
        boxShadow: isToday && !isSel ? `inset 0 0 0 1.5px ${DS.accent}` : 'none',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        transition: 'background 0.12s',
      }}
    >
      {label}
      {has && (
        <span style={{
          position: 'absolute', bottom: 5, left: '50%', transform: 'translateX(-50%)',
          width: 4, height: 4, borderRadius: '50%',
          background: isSel ? 'rgba(255,255,255,0.9)' : DS.accent,
        }} />
      )}
    </button>
  );
};

const MiniMonthCalendar = ({ selectedISO, todayISO, sessionDays, onSelect }) => {
  const seed = selectedISO ? new Date(selectedISO + 'T12:00:00') : new Date();
  const [view, setView] = React.useState({ y: seed.getFullYear(), m: seed.getMonth() });
  const first = new Date(view.y, view.m, 1);
  const monthLabel = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const startOffset = (first.getDay() + 6) % 7;                 // Monday-first
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const shift = (delta) => setView(v => { const n = new Date(v.y, v.m + delta, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  const navBtn = (icon, onClick, title) => (
    <button onClick={onClick} title={title} style={{
      width: 26, height: 26, borderRadius: 7, border: `1px solid ${DS.border}`,
      background: DS.bg, color: DS.muted, cursor: 'pointer',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    }}><Icon name={icon} size={14} /></button>
  );
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const weekRows = Math.ceil(cells.length / 7);                // 5 or 6 rows
  return (
    <div style={{ width: 236, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        {navBtn('chevron_l', () => shift(-1), 'Previous month')}
        <span style={{ fontSize: 13, fontWeight: 600, color: DS.text }}>{monthLabel}</span>
        {navBtn('chevron_r', () => shift(1), 'Next month')}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3, marginBottom: 4 }}>
        {CAL_DOW.map((d, i) => (
          <div key={i} style={{ textAlign: 'center', fontSize: 10, fontWeight: 600, color: DS.muted }}>{d[0]}</div>
        ))}
      </div>
      {/* Weeks fill the remaining height so the calendar matches the list beside
          it (no empty space below). minmax keeps a comfortable min cell height. */}
      <div style={{
        flex: 1, display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)',
        gridTemplateRows: `repeat(${weekRows}, minmax(34px, 1fr))`, gap: 3,
      }}>
        {cells.map((d, i) => {
          if (d == null) return <span key={i} />;
          const iso = `${view.y}-${String(view.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          return (
            <CalDay key={i} label={d} iso={iso}
              isSel={iso === selectedISO} isToday={iso === todayISO}
              has={sessionDays && sessionDays.has(iso)} onSelect={onSelect} />
          );
        })}
      </div>
    </div>
  );
};

// ── Schedule content — list (scrolling rows) vs board (carousel of cards) ────
// Each row/card opens THAT session (class on a date), never a generic grid.
const ScheduleList = ({ sessions, onOpen }) => (
  <div style={{ maxHeight: 300, overflowY: 'auto', marginRight: -6 }}>
    {sessions.map((s, i, arr) => (
      <AdminSessionRow key={i} s={s} last={i === arr.length - 1} onClick={() => onOpen(s)} pad="9px 8px" />
    ))}
  </div>
);

const SessionBoardCard = ({ s, onClick }) => {
  const [hov, setHov] = React.useState(false);
  const meta = s.status === 'no_teacher' ? { tone: 'warning', label: 'No teacher' }
    : s.status === 'done' ? { tone: 'positive', label: 'Attendance taken' }
      : { tone: 'neutral', label: 'Upcoming' };
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        flex: '0 0 auto', width: 198, aspectRatio: '1 / 1', scrollSnapAlign: 'start', cursor: 'pointer',
        border: `1px solid ${hov ? DS.accent : DS.cardBorder}`, borderRadius: 12, padding: 15,
        background: DS.bg, display: 'flex', flexDirection: 'column',
        boxShadow: hov ? DS.cardShadow : 'none', transition: 'border-color 0.12s, box-shadow 0.12s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 16, fontWeight: 700, color: DS.text, fontVariantNumeric: 'tabular-nums' }}>{s.time}</span>
        <span style={{ width: 3, height: 20, borderRadius: 2, background: adminSubjectColor(s.subject) }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, marginTop: 12 }}>
        <div style={{
          fontSize: 13.5, fontWeight: 700, color: DS.text, lineHeight: 1.3,
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        }}>{s.subject}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 9, fontSize: 12, color: DS.muted, minWidth: 0 }}>
          <Icon name="user" size={12} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.teacher || 'Unassigned'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 12, color: DS.muted }}>
          <Icon name="pin" size={12} />{s.room}
        </div>
      </div>
      <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
    </div>
  );
};

const ScheduleBoard = ({ sessions, onOpen }) => {
  const ref = React.useRef(null);
  const by = (dir) => ref.current && ref.current.scrollBy({ left: dir * 220, behavior: 'smooth' });
  const arrow = (icon, dir, title) => (
    <button onClick={() => by(dir)} title={title} style={{
      width: 28, height: 28, borderRadius: 8, border: `1px solid ${DS.border}`,
      background: DS.bg, color: DS.muted, cursor: 'pointer',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    }}><Icon name={icon} size={15} /></button>
  );
  return (
    <div>
      {sessions.length > 2 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 10 }}>
          {arrow('chevron_l', -1, 'Scroll left')}
          {arrow('chevron_r', 1, 'Scroll right')}
        </div>
      )}
      <div ref={ref} style={{
        display: 'flex', gap: 12, overflowX: 'auto', overflowY: 'hidden',
        scrollSnapType: 'x mandatory', padding: '2px 2px 12px',
      }}>
        {sessions.map((s, i) => <SessionBoardCard key={i} s={s} onClick={() => onOpen(s)} />)}
      </div>
    </div>
  );
};

// Month-over-month % change from a series (last vs previous point) — used
// for the headline delta on the trend cards. Derived, never invented.
const trendDelta = (arr = []) => {
  if (arr.length < 2 || !arr[arr.length - 2]) return null;
  const prev = arr[arr.length - 2], cur = arr[arr.length - 1];
  return Math.round(((cur - prev) / prev) * 1000) / 10;
};

// Trend card: quiet label → headline number → delta chip → soft area chart.
const TrendCard = ({ label, headline, delta, series, labels, color, onOpen }) => (
  <Card>
    <div style={{ padding: '18px 20px 0' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: DS.muted }}>{label}</div>
          <div style={{
            fontSize: 26, fontWeight: 700, color: DS.text, letterSpacing: '-0.6px',
            marginTop: 6, fontVariantNumeric: 'tabular-nums',
          }}>{headline}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 7 }}>
            {delta != null && (
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 6,
                background: delta >= 0 ? DS.successBg : DS.dangerBg,
                color: delta >= 0 ? DS.success : DS.danger,
              }}>
                <Icon name={delta >= 0 ? 'trending_up' : 'trending_dn'} size={12} />
                {Math.abs(delta)}%
              </span>
            )}
            <span style={{ fontSize: 12, color: DS.muted }}>vs last month</span>
          </div>
        </div>
        <Btn variant="ghost" icon="chevron_r" small onClick={onOpen}>Reports</Btn>
      </div>
    </div>
    <div style={{ padding: '10px 12px 10px 4px', height: 150 }}>
      <LineChart labels={labels} series={[{ ...series, color }]} height="auto" area />
    </div>
  </Card>
);

const AdminDashboard = () => {
  const [announcementOpen, setAnnouncementOpen] = React.useState(false);
  const [announcementText, setAnnouncementText] = React.useState('');
  const [announcementSent, setAnnouncementSent] = React.useState(false);

  const go = (pg) => window.__navigate && window.__navigate('admin', pg);

  // "Finish setting up" prompt — the ACTIVE centre's checklist, from the one
  // status object the Centres drawer and Settings → Centre also read
  // (centreSetupStatus). Completion is derived from the centre's data; the only
  // stored bit is a per-centre dismissal, undone from Settings → Centre. The
  // subscription hook is here for reactivity: a dismiss re-renders at once.
  if (window.useSubscriptionStore) window.useSubscriptionStore();
  const setup = window.centreSetupStatus ? window.centreSetupStatus() : null;
  const showSetup = !!(setup && setup.centre && !setup.complete && !setup.dismissed);
  const nextSetupStep = setup ? setup.steps.find(s => !s.done) : null;

  // ── Everything below derives from the centre-metrics selector layer
  //    (single source of truth). No hardcoded student / at-risk / session /
  //    capacity / outstanding figures — one number per concept, centre-scoped.
  const cm = window.centreMetrics;
  const money = window.invMoney || (n => `£${Math.round(n || 0).toLocaleString()}`);
  const invRollup = cm.getInvoiceRollup();
  const sessions  = cm.getSessionsWeek();
  const capacity  = cm.getCapacityUsed();

  // ONE at-risk definition (§2/§6): threshold breach OR staff flag, kept
  // advisory + explainable (the reason travels with each row — Children's-Code
  // Part D forbids opaque profiling of a minor).
  const flaggedRows = cm.getAtRiskStudents().map(s => ({
    name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || 'Student',
    subject: (s.subjects || [])[0] || '—',
    reason: cm.atRiskReason(s),
    severity: ((typeof s.attendance === 'number' && s.attendance < 70) ||
               (window.studentAttainment(s) != null && window.studentAttainment(s) < 55)) ? 'danger' : 'warning',
  }));
  const flaggedCount = flaggedRows.length;

  // useAttendanceStore is window-exported; useAdminStore is a bare global const
  // (classic scripts don't attach top-level `const` to window), so fall back to it.
  const attStore   = window.useAttendanceStore ? window.useAttendanceStore() : null;
  const adminStore = window.useAdminStore ? window.useAdminStore()
    : (typeof useAdminStore === 'function' ? useAdminStore() : null);

  // Registers that never got taken — the one operational gap an admin can actually
  // close today, and the thing the hero was missing entirely. Derived from the same
  // materialised sessions the Attendance screen reads (derive-don't-store), so the
  // number here and the queue there can never disagree.
  const registerGap = React.useMemo(() => {
    if (!attStore || !adminStore || !window.materialiseSessions) return { total: 0, lapsed: 0 };
    const cls = (adminStore.classes || []).filter(c => c.status !== 'paused' && c.status !== 'archived');
    // Same window the Attendance screen materialises, so the hero's count and the
    // queue it links to are the same number — not two answers to one question.
    const all = window.materialiseSessions(cls, window.REGISTER_SETTINGS, window.getNow(), attStore, { backDays: 9, fwdDays: 2 });
    const needs = all.filter(x => x.derived.state === 'awaiting' || x.derived.state === 'lapsed');
    return { total: needs.length, lapsed: needs.filter(x => x.derived.state === 'lapsed').length };
  }, [attStore, adminStore]);

  // ── Schedule browser — centre-wide sessions materialised from the same
  //    source the attendance screen uses (derive-don't-store), grouped by day so
  //    the mini-calendar can browse any date. A wide window covers a few months
  //    of navigation; cancelled sessions are dropped rather than invented.
  const todayISO = window.attIso ? window.attIso(new Date(window.getNow())) : adminIsoOf(new Date());
  const [selectedDate, setSelectedDate] = React.useState(todayISO);
  const [scheduleView, setScheduleView] = React.useState('list');
  const [alertsExpanded, setAlertsExpanded] = React.useState(false);
  const [openSessionRef, setOpenSessionRef] = React.useState(null);   // { classId, date } in the session drawer

  const schedule = React.useMemo(() => {
    const empty = { byDay: new Map(), days: new Set() };
    if (!attStore || !adminStore || !window.materialiseSessions) return empty;
    const now = window.getNow();
    const classes = (adminStore.classes || []).filter(c => c.status !== 'paused' && c.status !== 'archived');
    const all = window.materialiseSessions(classes, window.REGISTER_SETTINGS, now, attStore, { backDays: 45, fwdDays: 92 });
    const byDay = new Map();
    all.forEach(s => {
      if (s.derived.state === 'cancelled') return;
      if (!byDay.has(s.dateISO)) byDay.set(s.dateISO, []);
      byDay.get(s.dateISO).push(s);
    });
    byDay.forEach(list => list.sort((a, b) => a.starts_at - b.starts_at));
    return { byDay, days: new Set(byDay.keys()) };
  }, [attStore, adminStore]);

  // ── Alerts (a chip only when its count > 0) — all derived ──
  // "What's on today" is asked ONCE: the unstaffed check reads the same
  // materialised sessions the schedule card below renders, so the alert and the
  // card can never disagree about today.
  const unstaffedToday = (schedule.byDay.get(todayISO) || []).filter(s => !s.teacher).length;
  // Teacher class-change requests waiting on an admin (decision #46) — only while
  // any are pending; lands on the Classes page's Requests view.
  const classRequests = window.useClassRequests ? window.useClassRequests() : [];
  const openClassRequests = classRequests.filter(r => r.status === 'open').length;

  // Ranked most-urgent first (money, then today's cover, then registers, then
  // pupils, then teacher requests) and capped: past ALERT_CAP the rest fold behind
  // "+N more", so the hero stays scannable however many alert types are added later.
  const ALERT_CAP = 3;
  const alerts = [
    invRollup.overdue > 0 && { key: 'inv', tone: 'danger', icon: 'invoice',
      text: `${money(invRollup.overdue)} in overdue invoices to chase`, cta: 'View invoices', onClick: () => go('invoices') },
    unstaffedToday > 0 && { key: 'staff', tone: 'warning', icon: 'calendar',
      text: `${unstaffedToday} session${unstaffedToday !== 1 ? 's' : ''} today without a teacher`, cta: 'Open schedule', onClick: () => go('schedule') },
    registerGap.total > 0 && { key: 'reg', tone: registerGap.lapsed ? 'danger' : 'warning', icon: 'clock',
      text: `${registerGap.total} session${registerGap.total !== 1 ? 's' : ''} with no register taken`, cta: 'Open attendance', onClick: () => go('attendance') },
    flaggedCount > 0 && { key: 'flag', tone: 'warning', icon: 'alert',
      text: `${flaggedCount} student${flaggedCount !== 1 ? 's' : ''} flagged on attendance or progress`, cta: 'Review students', onClick: () => go('students') },
    openClassRequests > 0 && { key: 'creq', tone: 'info', icon: 'send',
      text: `${openClassRequests} class request${openClassRequests !== 1 ? 's' : ''} from teachers waiting`, cta: 'Review requests',
      onClick: () => { window.__classesPane = 'requests'; go('classes'); } },
  ].filter(Boolean);
  const visibleAlerts = alertsExpanded ? alerts : alerts.slice(0, ALERT_CAP);
  const hiddenAlerts = alerts.length - visibleAlerts.length;

  // ── KPIs — every hero value is wired (no dashes, §8). ──
  // Every figure here is something an admin can act on the SAME DAY. Capacity used
  // moved to the Classes page (it barely moves week to week and belongs next to the
  // classes it describes); sessions became "today" rather than "this week"; and
  // registers outstanding — the thing actually chased each morning — took its place.
  // Active students carries net MOVEMENT underneath: level says where the centre
  // is, change says where it's going.
  const movement = cm.getStudentMovement ? cm.getStudentMovement() : null;
  const movementSub = movement && (movement.joined || movement.left)
    ? `+${movement.joined} joined · −${movement.left} left this month`
    : `${cm.getClassEnrolments()} enrolments`;
  const kpis = [
    { label: 'Active students',   value: String(cm.getActiveStudentCount()), sub: movementSub },
    { label: 'Attendance (week)', value: `${cm.getAttendanceWeek()}%`,        sub: 'across active students' },
    { label: 'Sessions today',    value: String(sessions.today),              sub: `${sessions.total} this week` },
    { label: 'Registers out',     value: String(registerGap.total),           sub: registerGap.total ? `${registerGap.lapsed} past the late window` : 'all taken' },
    { label: 'Outstanding',       value: money(invRollup.outstanding),        sub: invRollup.overdue > 0 ? `${money(invRollup.overdue)} overdue` : 'all current' },
  ];

  // Clicking a session on the mini-calendar opens THAT session in the same right-hand
  // session drawer the Timetable uses, over the dashboard — no page change.
  const openSession = (s) => setOpenSessionRef({ classId: s.classId, date: s.dateISO });

  const daySessions = (schedule.byDay.get(selectedDate) || []).map(s => ({
    classId: s.classId,
    dateISO: s.dateISO,
    time: new Date(s.starts_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    subject: s.name,
    teacher: s.teacher || '',
    room: s.room || '—',
    status: !s.teacher ? 'no_teacher' : (s.derived.state === 'recorded' ? 'done' : 'upcoming'),
  }));
  const selectedDateLabel = new Date(selectedDate + 'T12:00:00')
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  // ── Trends — split the existing 6-month series into two panels ──
  const enrolSeries = revenueData.series.find(s => /enrol/i.test(s.label));
  const revSeries   = revenueData.series.find(s => /£|revenue/i.test(s.label));
  const last6 = (arr) => arr.slice(-6);
  const trendLabels = last6(revenueData.labels);

  // ── Outstanding invoices preview — no source yet ────────────────
  const outstandingInvoices = [];   // TODO: wire top overdue invoices

  // ── Per-user customisation — toggle which sections appear ───────
  const SECTIONS = [
    { id: 'alerts',    label: 'Alerts',                  hint: 'Things that need attention now' },
    { id: 'kpis',      label: 'Key metrics',             hint: 'Students, attendance, sessions…' },
    { id: 'today',     label: "Today's schedule",        hint: 'Sessions running today' },
    { id: 'trends',    label: 'Trends',                  hint: 'Enrolment & revenue charts' },
    { id: 'flagged',   label: 'Students needing attention' },
    { id: 'invoices',  label: 'Outstanding invoices' },
    { id: 'activity',  label: 'Recent activity' },
  ];
  const prefs = useDashboardPrefs('tutoros.dash.admin.v1', SECTIONS);
  const [customiseOpen, setCustomiseOpen] = React.useState(false);
  const show = prefs.isOn;

  const dateStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div style={pageFrame()}>
      {/* ── Hero — title, alert chips, KPI stat band on one ink panel ── */}
      <section style={{ ...heroSurface(), marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{
              fontSize: 11.5, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase',
              color: HERO_TXT.faint,
            }}>{cm.getActiveCentre().name} · {dateStr}</div>
            <h1 style={{ fontSize: 24, fontWeight: 700, color: '#fff', margin: '8px 0 0', letterSpacing: '-0.5px' }}>
              Centre overview
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <HeroGhostBtn icon="megaphone" onClick={() => setAnnouncementOpen(true)}>Send announcement</HeroGhostBtn>
            <HeroGhostBtn icon="settings" onClick={() => setCustomiseOpen(true)}>Customise</HeroGhostBtn>
          </div>
        </div>

        {/* Alert chips — each appears only when its own count is non-zero. When every
            check comes back clean the strip collapses to a single "all clear" line
            rather than vanishing: an empty hero can't tell you whether nothing is
            wrong or nothing was checked. */}
        {show('alerts') && (
          alerts.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>
              {visibleAlerts.map(a => <HeroAlertChip key={a.key} {...a} />)}
              {hiddenAlerts > 0 && (
                <button onClick={() => setAlertsExpanded(true)} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, cursor: 'pointer',
                  background: 'transparent', border: '1px dashed rgba(255,255,255,0.22)', color: HERO_TXT.soft, fontSize: 12.5, fontWeight: 600,
                }}>+{hiddenAlerts} more</button>
              )}
            </div>
          ) : (
            // Names every check it ran, so "nothing shown" reads as a clean bill of
            // health — and teaches the admin what the alerts would tell them.
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 18, fontSize: 12.5, color: HERO_TXT.soft }}>
              <span style={{ display: 'flex', color: '#86EFAC' }}><Icon name="check" size={14} /></span>
              Nothing needs attention — no overdue invoices, every session today has a teacher, every register is in and no students are flagged.
            </div>
          )
        )}

        {/* KPI stat band */}
        {show('kpis') && <HeroStatBand stats={kpis} />}
      </section>

      {/* ── Set up your centre (per-centre checklist prompt) ─────── */}
      {showSetup && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 24,
          padding: '16px 20px', borderRadius: 12,
          background: DS.card, border: `1px solid ${DS.cardBorder}`, boxShadow: DS.cardShadow,
        }}>
          <div style={{
            width: 42, height: 42, borderRadius: 11, flexShrink: 0,
            background: `linear-gradient(135deg, ${DS.accent}, ${shadeColor(DS.accent, -18)})`,
            color: '#fff', boxShadow: `0 3px 10px ${DS.accent}40`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Icon name="zap" size={20} />
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: DS.text }}>Finish setting up {setup.centre.name}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 4 }}>
                {setup.steps.map(s => (
                  <span key={s.id} title={s.title} style={{
                    width: 30, height: 5, borderRadius: 3,
                    background: s.done ? DS.accent : DS.border,
                  }} />
                ))}
              </div>
              <span style={{ fontSize: 12.5, color: DS.muted }}>
                {setup.total - setup.done} of {setup.total} steps to go
                {nextSetupStep ? <> — next: {nextSetupStep.title.toLowerCase()}.</> : '.'}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Straight to the next step's flow — works for every centre admin, not
                only the account owner who can open the Centres page. */}
            {nextSetupStep && <Btn variant="primary" icon="chevron_r" onClick={() => go(nextSetupStep.route)}>{nextSetupStep.cta}</Btn>}
            <button
              onClick={() => window.setSetupDismissed && window.setSetupDismissed(setup.centre.id, true)}
              title="Hide for this centre — bring it back from Settings → Centre"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: DS.faint, padding: 6, borderRadius: 6, display: 'flex' }}>
              <Icon name="x" size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ── Schedule (browse any day · list or board view) ─────────── */}
      {show('today') && (
      <Card title="Schedule" style={{ marginBottom: 24 }} actions={[
        <Segmented key="v" value={scheduleView} onChange={setScheduleView} options={[
          { id: 'list',  label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="list" size={14} />List</span> },
          { id: 'board', label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="grid" size={14} />Board</span> },
        ]} />,
      ]}>
        <div style={{ display: 'flex', gap: 34, padding: 20, flexWrap: 'wrap' }}>
          <MiniMonthCalendar
            selectedISO={selectedDate}
            todayISO={todayISO}
            sessionDays={schedule.days}
            onSelect={setSelectedDate}
          />
          <div style={{ flex: 1, minWidth: 264, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: DS.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                  {selectedDateLabel}
                  {selectedDate === todayISO && (
                    <span style={{ fontSize: 11, fontWeight: 600, color: DS.accent, background: DS.accentLight, padding: '1px 8px', borderRadius: 20 }}>Today</span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: DS.muted, marginTop: 2 }}>
                  {daySessions.length} session{daySessions.length !== 1 ? 's' : ''}
                </div>
              </div>
              <Btn variant="ghost" icon="chevron_r" small onClick={() => go('schedule')}>Full schedule</Btn>
            </div>
            {daySessions.length === 0 ? (
              <div style={{
                flex: 1, minHeight: 168, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center',
                color: DS.muted, padding: '24px 16px',
              }}>
                <Icon name="calendar" size={22} color={DS.border} />
                <div style={{ fontSize: 13 }}>No sessions scheduled for this day.</div>
              </div>
            ) : scheduleView === 'list' ? (
              <ScheduleList sessions={daySessions} onOpen={openSession} />
            ) : (
              <ScheduleBoard sessions={daySessions} onOpen={openSession} />
            )}
          </div>
        </div>
      </Card>
      )}

      {/* ── Trends (two-up: headline number + delta + soft area) ──── */}
      {show('trends') && (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginBottom: 24 }}>
        {enrolSeries && (
          <div style={{ flex: '1 1 300px', minWidth: 0 }}>
            <TrendCard
              label="Enrolment"
              headline={String(enrolSeries.data[enrolSeries.data.length - 1])}
              delta={trendDelta(enrolSeries.data)}
              series={{ ...enrolSeries, data: last6(enrolSeries.data) }}
              labels={trendLabels}
              color="#0891B2"
              onOpen={() => go('reports')}
            />
          </div>
        )}
        {revSeries && (
          <div style={{ flex: '1 1 300px', minWidth: 0 }}>
            <TrendCard
              label="Revenue billed"
              headline={money(revSeries.data[revSeries.data.length - 1])}
              delta={trendDelta(revSeries.data)}
              series={{ ...revSeries, data: last6(revSeries.data) }}
              labels={trendLabels}
              color={DS.accent}
              onOpen={() => go('reports')}
            />
          </div>
        )}
      </div>
      )}

      {/* ── Flagged students preview (derived — centreMetrics.getAtRiskStudents) ── */}
      {show('flagged') && (
      <Card
        title="Students needing attention"
        style={{ marginBottom: 24 }}
        actions={[
          <StatusPill key="c" tone="warning">{flaggedCount} flagged</StatusPill>,
          <Btn key="v" variant="ghost" icon="chevron_r" small onClick={() => go('students')}>See all</Btn>,
        ]}
      >
        {flaggedRows.slice(0, 6).map((s, i, arr) => {
          const last = i === Math.min(arr.length, 6) - 1;
          return (
            <HoverRow key={s.name} onClick={() => go('students')} last={last}>
              <Avatar name={s.name} size={32} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: DS.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</div>
                <div style={{ fontSize: 12, color: DS.muted, marginTop: 1 }}>{s.subject} · {s.reason}</div>
              </div>
              <StatusPill tone={s.severity === 'danger' ? 'negative' : 'warning'} dot>
                {s.severity === 'danger' ? 'Critical' : 'Moderate'}
              </StatusPill>
              <Icon name="chevron_r" size={14} color={DS.faint} />
            </HoverRow>
          );
        })}
      </Card>
      )}

      {/* ── Bottom two-up: outstanding invoices · recent activity ─── */}
      {(show('invoices') || show('activity')) && (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        {/* Outstanding invoices */}
        {show('invoices') && (
        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <Card title="Outstanding invoices" style={{ height: '100%' }} actions={[
            <Btn key="v" variant="ghost" icon="chevron_r" small onClick={() => go('invoices')}>See all</Btn>,
          ]}>
            {outstandingInvoices.length === 0 ? (
              <EmptyState
                icon="invoice"
                title="Nothing outstanding to show"
                message="Top overdue invoices will appear here once the invoices store is connected."
                action={<Btn variant="secondary" icon="invoice" small onClick={() => go('invoices')}>Open invoices</Btn>}
              />
            ) : (
              <>
                {outstandingInvoices.slice(0, 5).map((inv, i, arr) => (
                  <HoverRow key={i} last={i === Math.min(arr.length, 5) - 1}>
                    <Avatar name={inv.name} size={32} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: DS.text }}>{inv.name}</div>
                      <div style={{ fontSize: 12, color: DS.muted }}>{inv.class}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: DS.text, fontVariantNumeric: 'tabular-nums' }}>{inv.amount}</div>
                      <div style={{ fontSize: 11, color: DS.danger }}>{inv.daysOverdue}d overdue</div>
                    </div>
                  </HoverRow>
                ))}
                <SeeAll onClick={() => go('invoices')} />
              </>
            )}
          </Card>
        </div>
        )}

        {/* Recent activity (real — recentActivity mock) as a timeline */}
        {show('activity') && (
        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <Card title="Recent activity" style={{ height: '100%' }}>
            <div style={{ padding: '14px 20px 10px' }}>
              {recentActivity.slice(0, 5).map((a, i, arr) => {
                const tone = a.type === 'alert'
                  ? { dot: DS.danger, ring: DS.dangerBg }
                  : a.type === 'invoice'
                    ? { dot: DS.warning, ring: DS.warningBg }
                    : { dot: DS.success, ring: DS.successBg };
                const isLast = i === arr.length - 1;
                return (
                  <div key={i} style={{ display: 'flex', gap: 13 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 10, flexShrink: 0 }}>
                      <div style={{
                        width: 9, height: 9, borderRadius: '50%', marginTop: 4, flexShrink: 0,
                        background: tone.dot, boxShadow: `0 0 0 3px ${tone.ring}`,
                      }} />
                      {!isLast && <div style={{ width: 2, flex: 1, background: DS.border, margin: '7px 0 3px' }} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0, paddingBottom: isLast ? 6 : 18 }}>
                      <div style={{ fontSize: 12.5, color: DS.sub, lineHeight: 1.45 }}>{a.text}</div>
                      <div style={{ fontSize: 11, color: DS.faint, marginTop: 3 }}>{a.time}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
        )}
      </div>
      )}

      {/* ── Customise dashboard modal ─────────────────────────────── */}
      <CustomiseModal open={customiseOpen} onClose={() => setCustomiseOpen(false)} prefs={prefs} />

      {/* ── Announcement modal (shared Modal chrome; behaviour unchanged) ── */}
      <Modal
        open={announcementOpen}
        onClose={() => setAnnouncementOpen(false)}
        title="Send announcement"
        subtitle="Sent to all parents and teachers"
        icon="megaphone"
        width={500}
        footer={!announcementSent && (
          <>
            <Btn variant="secondary" onClick={() => setAnnouncementOpen(false)}>Cancel</Btn>
            <Btn variant="primary" icon="send" onClick={() => { setAnnouncementSent(true); setTimeout(() => { setAnnouncementOpen(false); setAnnouncementSent(false); }, 1500); }}>
              Send to all
            </Btn>
          </>
        )}
      >
        {announcementSent ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: DS.success }}>
            <Icon name="check" size={32} />
            <div style={{ marginTop: 8, fontWeight: 600 }}>Announcement sent!</div>
          </div>
        ) : (
          <>
            <Field label="Subject">
              <Input placeholder="e.g. Centre closed Monday 28 April" />
            </Field>
            <Field label="Message" style={{ marginBottom: 0 }}>
              <Textarea
                rows={4}
                value={announcementText}
                onChange={e => setAnnouncementText(e.target.value)}
                placeholder="Write your announcement here..."
              />
            </Field>
          </>
        )}
      </Modal>

      {openSessionRef && window.SessionDrawer && (
        <window.SessionDrawer classId={openSessionRef.classId} date={openSessionRef.date} role="admin" onClose={() => setOpenSessionRef(null)} />
      )}
    </div>
  );
};

Object.assign(window, { AdminDashboard });
