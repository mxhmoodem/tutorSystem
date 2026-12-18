// ══════════════════════════════════════════════════════════════
//  All Aces — Extra Admin Pages
// ══════════════════════════════════════════════════════════════

// ─── Shared admin store (localStorage-backed) ───────────────────────────────────
// Teachers, classes and students live here so that add / invite / create flows
// actually persist and reflect across the admin pages.
const ADMIN_STORE_KEY = 'admin_store_v4';

// Seed data (SEED_TEACHERS, SEED_CLASSES, SEED_STUDENTS, SEED_SUBJECTS) and the
// read-only roster (allStudents) live in mocks/adminPages.mock.jsx, loaded
// before this file in index.html.

// Normalise a class/teacher/student subject label down to a base subject name so
// it can be matched against the subjects list (e.g. "GCSE English Lit." → "English").
const normSubject = s => (s || '')
  .replace(/^(GCSE|A-?Level|AS-?Level|KS\d|IB)\s+/i, '')
  .replace(/\bLit\.?\b/i, 'Literature')
  .replace(/\bMaths\b/i, 'Mathematics')
  .trim()
  .toLowerCase();

// Does an entity (by one or more subject labels) belong to subject `sub`?
// A label may be compound ("Mathematics / Further Maths", "Science / Biology"),
// so we split it into individual subjects and match each exactly against the base
// — this keeps e.g. "Science" from swallowing "Computer Science".
const matchesSubject = (sub, labels) => {
  const base = normSubject(sub.name);
  if (!base) return false;
  return (labels || []).some(l =>
    (l || '').split(/[/,]/).some(part => normSubject(part) === base));
};

const useAdminStore = () => {
  const read = () => {
    try {
      const raw = localStorage.getItem(ADMIN_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // Backfill keys added after the first version of the store shipped.
        return {
          teachers: parsed.teachers || SEED_TEACHERS,
          classes:  parsed.classes  || SEED_CLASSES,
          students: parsed.students || SEED_STUDENTS,
          subjects: parsed.subjects || SEED_SUBJECTS,
          // Configurable dimensions — admin-extensible { id, name } lists. Backfilled
          // so stored blobs from before these shipped still load with the seed values.
          yearGroups: parsed.yearGroups || SEED_YEAR_GROUPS,
          levels:     parsed.levels     || SEED_LEVELS,
          examBoards: parsed.examBoards || SEED_EXAM_BOARDS,
          holidays:   parsed.holidays   || {},   // { teacherId: [{ id, from, to, reason }] }
          // Teaching availability (decision #55) — { teacherId: { weekly, blackouts, setBy, updatedAt } }
          availability: parsed.availability || SEED_AVAILABILITY,
        };
      }
    } catch (e) { /* ignore */ }
    return { teachers: SEED_TEACHERS, classes: SEED_CLASSES, students: SEED_STUDENTS, subjects: SEED_SUBJECTS, yearGroups: SEED_YEAR_GROUPS, levels: SEED_LEVELS, examBoards: SEED_EXAM_BOARDS, holidays: {}, availability: SEED_AVAILABILITY };
  };
  const [store, setStore] = React.useState(read);

  const persist = next => {
    setStore(next);
    try { localStorage.setItem(ADMIN_STORE_KEY, JSON.stringify(next)); } catch (e) { /* ignore */ }
  };

  const addTeacher    = t => persist({ ...store, teachers: [{ ...t, id: 't' + Date.now() }, ...store.teachers] });
  const updateTeacher = (id, patch) => persist({ ...store, teachers: store.teachers.map(t => t.id === id ? { ...t, ...patch } : t) });
  const addClass      = c => persist({ ...store, classes:  [{ ...c, id: c.id || 'c' + Date.now() }, ...store.classes] });
  const updateClass   = (id, patch) => persist({ ...store, classes: store.classes.map(c => c.id === id ? { ...c, ...patch } : c) });
  // Cover / substitute teacher while a class's regular teacher is away. The class
  // keeps its `teacher`; `cls.cover = { teacherId, teacher, from, to, reason }` (or
  // null) records the stand-in for a date window. coverActive()/effectiveTeacher()
  // (below) resolve which one applies on a given date, so cover reverts on its own.
  const setCover   = (classId, cover) => persist({ ...store, classes: store.classes.map(c => c.id === classId ? { ...c, cover } : c) });
  const clearCover = classId => persist({ ...store, classes: store.classes.map(c => c.id === classId ? { ...c, cover: null } : c) });
  // Apply a per-class { [classId]: coverObj|null } map in ONE persist. Lets the
  // teacher-profile "arrange cover" flow give each of an away teacher's classes its
  // own stand-in (or none) over the same away window — N separate setCover calls off
  // one pre-render snapshot would clobber each other (stale closure).
  const setCoversForClasses  = map => persist({ ...store, classes: store.classes.map(c => (c.id in map) ? { ...c, cover: map[c.id] } : c) });
  // Lift cover off every class an away teacher takes (the "remove all cover" button).
  const clearCoverForTeacher = awayName => persist({ ...store, classes: store.classes.map(c => c.teacher === awayName ? { ...c, cover: null } : c) });
  // A class's background (classCovers.jsx) — NOT the cover teacher above. Its own
  // write, never through updateClass, so a teacher's access stops at these two
  // fields. `actor` = { role, name }: an admin may change any class, a teacher only
  // their own. The input is validated against the one registry; null resets the
  // class to its subject default (both fields cleared). A refusal writes nothing.
  const setClassBackground = (classId, input, actor) => {
    const K = window.allAcesCovers;
    const cls = store.classes.find(c => c.id === classId);
    if (!cls) return { ok: false, error: 'not_found' };
    if (!K.canChangeBackground(actor, cls)) return { ok: false, error: 'forbidden' };
    const valid = K.validateCoverSelection(input);
    if (!valid.ok) return valid;
    const stored = K.toStoredCover(valid.value);
    persist({ ...store, classes: store.classes.map(c => c.id === classId ? { ...c, coverPresetId: stored.presetId, coverIconId: stored.iconId } : c) });
    return { ok: true };
  };
  // Create a class AND link its roster in one persist — avoids the stale-closure
  // problem of calling addClass then updateStudent N times (each off the same
  // pre-render snapshot would clobber the previous write).
  const createClassWithRoster = (cls, studentIds = []) => {
    const id = cls.id || 'c' + Date.now();
    const ids = new Set(studentIds);
    persist({
      ...store,
      classes: [{ ...cls, id }, ...store.classes],
      students: store.students.map(s => ids.has(s.id)
        ? { ...s, classIds: [...new Set([...(s.classIds || []), id])] }
        : s),
    });
    return id;
  };
  const addStudent    = s => persist({ ...store, students: [{ ...s, id: 's' + Date.now() }, ...store.students] });
  const updateStudent = (id, patch) => persist({ ...store, students: store.students.map(s => s.id === id ? { ...s, ...patch } : s) });
  const removeStudent = id => persist({ ...store, students: store.students.filter(s => s.id !== id) });
  const removeTeacher = id => persist({ ...store, teachers: store.teachers.filter(t => t.id !== id) });

  // Bulk inserts in a single persist — adding N records one-by-one off the same
  // pre-render snapshot would clobber each previous write (stale-closure), so the
  // CSV import + multi-teacher invite flows stamp every record then persist once.
  const addStudents = (list = []) => {
    const stamped = list.map((s, i) => ({ ...s, id: s.id || ('s' + (Date.now() + i)) }));
    persist({ ...store, students: [...stamped, ...store.students] });
    return stamped.map(s => s.id);
  };
  const addTeachers = (list = []) => {
    const stamped = list.map((t, i) => ({ ...t, id: t.id || ('t' + (Date.now() + i)) }));
    persist({ ...store, teachers: [...stamped, ...store.teachers] });
    return stamped.map(t => t.id);
  };

  // Class-level enrolment (§5 — staff only). Adds classId to each student's
  // classIds and recomputes the class's headcount from actual memberships, in one
  // persist. Distinct from account provisioning: a student must already exist.
  const enrolStudentsInClass = (classId, studentIds = []) => {
    const ids = new Set(studentIds);
    const nextStudents = store.students.map(s => ids.has(s.id)
      ? { ...s, classIds: [...new Set([...(s.classIds || []), classId])] }
      : s);
    const count = nextStudents.filter(s => (s.classIds || []).includes(classId)).length;
    persist({ ...store, students: nextStudents, classes: store.classes.map(c => c.id === classId ? { ...c, students: count } : c) });
  };
  const removeFromClass = (classId, studentId) => {
    const nextStudents = store.students.map(s => s.id === studentId
      ? { ...s, classIds: (s.classIds || []).filter(id => id !== classId) }
      : s);
    const count = nextStudents.filter(s => (s.classIds || []).includes(classId)).length;
    persist({ ...store, students: nextStudents, classes: store.classes.map(c => c.id === classId ? { ...c, students: count } : c) });
  };
  const addSubject    = s => persist({ ...store, subjects: [{ ...s, id: 'sub' + Date.now() }, ...store.subjects] });
  const updateSubject = (id, patch) => persist({ ...store, subjects: store.subjects.map(s => s.id === id ? { ...s, ...patch } : s) });
  const removeSubject = id => persist({ ...store, subjects: store.subjects.filter(s => s.id !== id) });

  // Append a value to a configurable dimension list ({ id, name }) and return the
  // new id, so a form can add-then-select a brand-new value inline. Re-uses an
  // existing entry (case-insensitively) instead of creating a duplicate.
  const addDimension = (key, prefix) => name => {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    const existing = (store[key] || []).find(d => d.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing.id;
    const id = prefix + Date.now();
    persist({ ...store, [key]: [...(store[key] || []), { id, name: trimmed }] });
    return id;
  };
  const addYearGroup = addDimension('yearGroups', 'yg');
  const addLevel     = addDimension('levels', 'lvl');
  const addExamBoard = addDimension('examBoards', 'eb');
  // Subjects carry extra fields (level/colour/description); the inline "add new"
  // path only needs a name, so wrap addSubject and return the created id.
  const addSubjectInline = name => {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    const existing = store.subjects.find(s => s.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing.id;
    const id = 'sub' + Date.now();
    persist({ ...store, subjects: [{ id, name: trimmed, level:'', color: subjectColor(trimmed), description:'' }, ...store.subjects] });
    return id;
  };

  const addHoliday = (teacherId, holiday) =>
    persist({ ...store, holidays: { ...store.holidays, [teacherId]: [{ ...holiday, id: 'h' + Date.now() }, ...(store.holidays[teacherId] || [])] } });
  const removeHoliday = (teacherId, holidayId) =>
    persist({ ...store, holidays: { ...store.holidays, [teacherId]: (store.holidays[teacherId] || []).filter(h => h.id !== holidayId) } });

  // Set by the teacher (Settings → Teaching), overridable by an admin (teacher
  // profile). `setBy` records which, so an override is visible to the teacher.
  const setAvailability = (teacherId, value, setBy) =>
    persist({ ...store, availability: { ...(store.availability || {}), [teacherId]: { ...value, setBy: setBy || 'teacher', updatedAt: new Date().toISOString() } } });

  return { ...store, setAvailability, addTeacher, addTeachers, updateTeacher, removeTeacher, addClass, updateClass, setCover, clearCover, setCoversForClasses, clearCoverForTeacher, setClassBackground, createClassWithRoster, enrolStudentsInClass, removeFromClass, addStudent, addStudents, updateStudent, removeStudent, addSubject, updateSubject, removeSubject, addSubjectInline, addYearGroup, addLevel, addExamBoard, addHoliday, removeHoliday };
};

// ─── Admin sub-navigation ───────────────────────────────────────────────────────
// Full-page flows (enrol student, add teacher, profiles, …) are real routes wired
// into the App router in index.html. We navigate via window.__navigate and stash the
// target entity id on window.__adminParam so the destination page can pick it up.
const adminNav = (page, param = null) => {
  window.__adminParam = param;
  if (window.__navigate) window.__navigate('admin', page);
};
const adminParam = () => window.__adminParam || null;

// Post to a class from wherever the admin is looking at it. Announcements have ONE
// composer (Communications) — permissions, audience resolution, reach counting and
// the safeguarding rules all live there, and a second inline composer on the Classes
// page would be a second set of those rules to keep in step. So this hands the class
// over as a prefill and jumps to it: the admin lands in the real composer with the
// class already selected. Class scope is an admin scope (canAnnounce), so no extra
// permission is implied by the entry point.
const announceToClass = (cls) => {
  if (!cls) return;
  window.__commsPrefill = { mode: 'class', classIds: [cls.id] };
  if (window.__navigate) window.__navigate('admin', 'comms:announcements');
};

const YEAR_GROUPS = ['Yr 7','Yr 8','Yr 9','Yr 10','Yr 11','Yr 12','Yr 13'];
const studentName = s => s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim();

// ─── Multi-step flow chrome (shared by enrol-student / add-teacher / add-class) ──
// The back control is the shared BackLink on its own line above the title (same
// placement as every other nested screen), and `backLabel` names where it goes.
const FlowHeader = ({ title, subtitle, onBack, backLabel = 'Back' }) => (
  <div style={{ marginBottom:24 }}>
    {onBack && <BackLink onClick={onBack} label={backLabel} />}
    <h1 style={{ fontSize:22, fontWeight:700, color:DS.text, margin:0, letterSpacing:'-0.4px' }}>{title}</h1>
    {subtitle && <p style={{ fontSize:14, color:DS.muted, margin:'4px 0 0' }}>{subtitle}</p>}
  </div>
);

const StepTabs = ({ steps, current, onJump }) => (
  <div style={{ display:'grid', gridTemplateColumns:`repeat(${steps.length}, 1fr)`, gap:12, marginBottom:24 }}>
    {steps.map((label, i) => {
      const done = i < current, active = i === current;
      return (
        <button key={label} onClick={() => i <= current && onJump(i)} style={{
          display:'flex', alignItems:'center', gap:12, textAlign:'left', cursor: i <= current ? 'pointer' : 'default',
          padding:'14px 16px', borderRadius:12,
          border:`1px solid ${active ? 'transparent' : DS.border}`,
          background: active ? DS.accent : DS.surface,
        }}>
          <div style={{
            width:28, height:28, borderRadius:'50%', flexShrink:0,
            display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700,
            background: active ? '#ffffff33' : done ? DS.accent : DS.border,
            color: active ? '#fff' : done ? '#fff' : DS.muted,
          }}>{done ? <Icon name="check" size={14} color="#fff" strokeWidth={2.5} /> : i + 1}</div>
          <span style={{ fontSize:13, fontWeight:600, color: active ? '#fff' : DS.sub }}>{label}</span>
        </button>
      );
    })}
  </div>
);

// Section header inside a flow card.
const FlowSection = ({ icon, title, children }) => (
  <div style={{ display:'flex', alignItems:'center', gap:9, marginBottom:18 }}>
    {icon && <Icon name={icon} size={18} color={DS.accent} />}
    <span style={{ fontSize:16, fontWeight:700, color:DS.text }}>{title}</span>
    {children}
  </div>
);

// Subject → accent colour, shared by classes grid + new-class preview.
const SUBJECT_COLORS = {
  'GCSE Mathematics': DS.accent, 'A-Level Mathematics': '#7C3AED',
  'GCSE Science': '#0891B2', 'A-Level Chemistry': '#0D9488', 'A-Level Physics':'#0D9488',
  'GCSE English Lit.': '#D97706', 'GCSE English Literature':'#D97706', 'GCSE History': '#DC2626',
};
const subjectColor = name => {
  if (SUBJECT_COLORS[name]) return SUBJECT_COLORS[name];
  const pool = ['#4F46E5','#0891B2','#0D9488','#D97706','#DC2626','#7C3AED'];
  const key = (name || '').toLowerCase();
  let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
};

const TEACHER_PALETTE = ['#4F46E5','#0891B2','#0D9488','#D97706','#DC2626','#7C3AED','#DB2777'];

// `allStudents` mock data moved to mocks/adminPages.mock.jsx.

// ─── Students List ─────────────────────────────────────────────────────────────
const AdminStudentsPage = () => {
  const store = useAdminStore();
  const cm = window.centreMetrics;
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState('all');
  const [selected, setSelected] = React.useState(null);

  // The Students page is the ACTIVE academic roster — provisioned-but-unclaimed
  // (pending/invited) accounts live on People & Invites, not here (§Students:
  // purge the "not yet active" noise). Filtering the live store by the SAME
  // predicate the selector counts use keeps this list == the Dashboard headcount.
  const students = store.students.filter(cm.isActiveStudent);
  // ONE at-risk definition (§2/§6) — threshold breach OR staff flag, explainable.
  const atRiskCount = students.filter(cm.isAtRisk).length;
  // Page-level averages, derived from the same filtered roster the table shows.
  const mean = (key) => students.length
    ? Math.round(students.reduce((a, st) => a + (st[key] || 0), 0) / students.length) : 0;
  const avgAttendance = mean('attendance'), avgHw = mean('hw');
  // Attainment is derived from assessment results (decision #50); pupils with no
  // results yet are left out of the average rather than counted as 0.
  const attns = students.map(st => window.studentAttainment(st)).filter(n => typeof n === 'number');
  const avgScore = attns.length ? Math.round(attns.reduce((a, b) => a + b, 0) / attns.length) : null;
  // Enrolments come from the ONE selector the Dashboard and Classes page use — a
  // second count of the same concept here (summing each student's classIds) gave a
  // different answer on the same screenful of data.
  const enrolments = cm.getClassEnrolments();

  const filtered = students.filter(s => {
    const name = studentName(s).toLowerCase();
    const matchSearch = name.includes(search.toLowerCase()) ||
      (s.subjects || []).some(sub => sub.toLowerCase().includes(search.toLowerCase()));
    const matchFilter = filter === 'all' || (filter === 'at-risk' ? cm.isAtRisk(s) : !cm.isAtRisk(s));
    return matchSearch && matchFilter;
  });

  // Export writes an audit entry (§6) and is DATA-MINIMISED (§9): it emits only
  // the fields already shown on this screen — no extra PII is pulled in for the
  // export. This surfaces minors' data, so AADC / Children's-Code minimisation
  // applies; a real backend would also gate this behind a permission + rate limit.
  const exportCsv = () => {
    const header = ['name', 'year', 'attendance', 'hw', 'attainment', 'status'];
    const rows = filtered.map(s => [studentName(s), s.year, s.attendance, s.hw, window.studentAttainment(s) ?? '', cm.isAtRisk(s) ? 'at-risk' : 'on-track']);
    (window.allAcesAudit || (() => {}))('export_csv', `students (${rows.length} records)`);
    try {
      const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const a = document.createElement('a'); a.href = url; a.download = 'students.csv'; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { /* ignore in prototype */ }
  };

  return (
    <div style={pageFrame()}>
      <PageHeader
        title="Students"
        subtitle={`${students.length} students · ${atRiskCount} at risk`}
        actions={[
          <Btn key="export" variant="secondary" icon="download" small onClick={exportCsv}>Export CSV</Btn>,
          <Btn key="add"    variant="primary"   icon="plus"     small onClick={() => adminNav('students_add')}>Add Student</Btn>,
        ]}
      />

      {/* Headline numbers as ONE inline band rather than a row of tiles — the table
          below is the content of this page, so the stats stay a strip, not a wall. */}
      <StatBand variant="plain" stats={[
        { label: 'Active students', value: students.length, sub: `${enrolments} enrolments` },
        { label: 'Avg attendance', value: `${avgAttendance}%`, sub: 'across active students',
          tone: avgAttendance < 90 ? DS.warning : undefined },
        { label: 'Avg homework', value: `${avgHw}%`, sub: 'completion rate',
          tone: avgHw < 70 ? DS.warning : undefined },
        { label: 'Avg attainment', value: avgScore == null ? '—' : `${avgScore}%`, sub: `from assessment results · ${attns.length} pupils` },
        { label: 'At risk', value: atRiskCount, sub: atRiskCount ? 'need a look' : 'none flagged',
          tone: atRiskCount ? DS.danger : DS.success,
          onClick: () => setFilter('at-risk'),
          hint: 'Attendance or progress below threshold, or flagged by staff' },
      ]} />

      {/* Filters + search */}
      <div style={{ display:'flex', gap:12, marginBottom:20, alignItems:'center' }}>
        <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or subject…" />
        <Segmented
          value={filter} onChange={setFilter}
          options={[
            { id:'all', label:'All', count:students.length },
            { id:'active', label:'On track', count:students.length - atRiskCount },
            { id:'at-risk', label:'At risk', count:atRiskCount },
          ]}
        />
      </div>

      <div style={{ display:'grid', gridTemplateColumns: selected ? '1fr 360px' : '1fr', gap:20 }}>
        <Card>
          <Table
            cols={['Student','Year','Subjects','Attendance','HW %','Attainment','Status']}
            rows={filtered.map(s => ({
              // The whole row is the target — a row that opens one thing doesn't need
              // a menu offering that same one thing.
              onClick: () => setSelected(s.id === (selected && selected.id) ? null : s),
              cells: [
                <div style={{ display:'flex', flexDirection:'column', gap:2 }}>
                  <span style={{ fontSize:13, fontWeight:600, color:DS.text }}>{studentName(s)}</span>
                  <span style={{ fontSize:11.5, color:DS.faint }}>Last seen {s.lastSeen}</span>
                </div>,
                <span style={{ fontSize:13, color:DS.muted }}>{s.year}</span>,
                <div style={{ display:'flex', flexWrap:'wrap', gap:4 }}>
                  {(s.subjects || []).slice(0,2).map(sub => (
                    <span key={sub} style={{ fontSize:11, padding:'2px 6px', background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:4, color:DS.sub }}>{sub}</span>
                  ))}
                  {(s.subjects || []).length > 2 && <span style={{ fontSize:11, color:DS.faint }}>+{s.subjects.length-2}</span>}
                </div>,
                // Colour + an icon cue for the danger tier, so "below threshold" doesn't
                // rely on colour alone (§8 accessibility). Numbers are the text backup.
                <span style={{ display:'inline-flex', alignItems:'center', justifyContent:'flex-end', gap:3, fontSize:13, fontWeight:600, color: s.attendance < 80 ? DS.danger : s.attendance < 90 ? DS.warning : DS.success }}>
                  {s.attendance < 80 && <Icon name="alert" size={11} />}{s.attendance}%
                </span>,
                <span style={{ display:'inline-flex', alignItems:'center', justifyContent:'flex-end', gap:3, fontSize:13, fontWeight:600, color: s.hw < 50 ? DS.danger : s.hw < 70 ? DS.warning : DS.success }}>
                  {s.hw < 50 && <Icon name="alert" size={11} />}{s.hw}%
                </span>,
                <ScorePill score={window.studentAttainment(s)} />,
                // At-risk is explainable on hover (the reason travels with the pill) —
                // advisory, never opaque (Children's-Code Part D).
                <span title={cm.isAtRisk(s) ? cm.atRiskReason(s) : 'On track'}>
                  <StatusPill status={cm.isAtRisk(s) ? 'At risk' : 'On track'} />
                </span>,
              ],
            }))}
          />
        </Card>

        {selected && (
          <Card title={studentName(selected)} actions={[
            <button key="x" onClick={() => setSelected(null)} style={{ background:'none', border:'none', cursor:'pointer', color:DS.muted }}>
              <Icon name="x" size={16} />
            </button>
          ]}>
            <div style={{ padding:'16px' }}>
              <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:20 }}>
                <Avatar name={studentName(selected)} size={44} />
                <div>
                  <div style={{ fontSize:15, fontWeight:700 }}>{studentName(selected)}</div>
                  <div style={{ fontSize:13, color:DS.muted }}>{selected.year} · {cm.isAtRisk(selected) ? `⚠ At risk — ${cm.atRiskReason(selected)}` : 'On track'}</div>
                </div>
              </div>
              {[
                ['Subjects', (selected.subjects || []).join(', ') || '—'],
                ['Classes', String((selected.classIds || []).length)],
                ['Teacher(s)', selected.teacher || '—'],
                ['Guardian', selected.guardianName || '—'],
                ['Attendance', `${selected.attendance}%`],
                ['HW Completion', `${selected.hw}%`],
                ['Attainment', window.studentAttainment(selected) == null ? 'No results yet' : `${window.studentAttainment(selected)}%`],
                ['Last Seen', selected.lastSeen],
              ].map(([l,v]) => (
                <div key={l} style={{ display:'flex', justifyContent:'space-between', padding:'9px 0', borderBottom:`1px solid ${DS.border}`, fontSize:13 }}>
                  <span style={{ color:DS.muted }}>{l}</span>
                  <span style={{ color:DS.text, fontWeight:500, textAlign:'right', maxWidth:180 }}>{v}</span>
                </div>
              ))}
              <div style={{ marginTop:16, display:'flex', flexDirection:'column', gap:8 }}>
                <Btn variant="primary" icon="user" onClick={() => adminNav('student_profile', selected.id)}>View Full Profile</Btn>
                <Btn variant="secondary" icon="message">Message Teacher</Btn>
                <Btn variant="secondary" icon="download">Export Report</Btn>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

// ─── Person forms — shared chrome for "Add student" / "Add teacher" ──────────────
// One scrolling page, two columns: the record itself on the left (personal,
// contact, guardians / professional) and the admin-side panels on the right
// (identifiers, academic / payroll, extras). Save, Save as draft and Cancel sit in
// the title row so they're reachable without scrolling a long form.
const PF_DIAL_CODES = ['+44','+353','+1','+33','+34','+49','+39','+31','+48','+91','+92','+880','+234','+254','+27','+971','+966','+90','+61','+86'];
const PF_GENDERS = ['Female','Male','Non-binary','Prefer not to say'];
const PF_RELATIONS = ['Mother','Father','Parent','Guardian','Grandparent','Carer','Sibling','Partner','Friend','Other'];
const pfTodayISO = () => new Date().toISOString().slice(0, 10);
// Number + dialling code → one stored string. A UK trunk "0" is dropped once a
// code is in front of it (+44 7700… not +44 07700…).
const pfJoinPhone = (code, num) => {
  const n = (num || '').trim();
  if (!n) return '';
  if (n.startsWith('+')) return n;
  return `${code} ${n.replace(/^0+/, '')}`;
};
const pfPhoneOk = num => !num.trim() || /^[\d\s()-]{6,}$/.test(num.trim());
const pfEmailOk = e => !e.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
const pfInvalidBg = on => (on ? { background: DS.dangerBg } : undefined);
const pfFileMeta = f => ({ name: f.name, size: f.size, type: f.type, addedOn: pfTodayISO() });
const pfFmtSize = b => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

// Profile photos are shrunk to a small JPEG before they touch localStorage — a raw
// 2 MB upload would eat most of the store's quota on its own.
const pfDownscaleImage = (file, max = 192) => new Promise(resolve => {
  const reader = new FileReader();
  reader.onerror = () => resolve(null);
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => resolve(null);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

// Draft persistence: one slot per form, restored on the next visit until the
// record is saved or the draft discarded. `omit` keeps secrets (a temporary
// password) out of storage.
const usePfDraft = (key, initial, omit = []) => {
  const storageKey = 'tutoros.draft.' + key;
  const [restored, setRestored] = React.useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch (e) { return null; }
  });
  const [form, setForm] = React.useState(() => (restored && restored.form ? { ...initial, ...restored.form } : initial));
  const [savedAt, setSavedAt] = React.useState(null);
  const saveDraft = () => {
    const copy = { ...form };
    omit.forEach(k => { delete copy[k]; });
    try {
      localStorage.setItem(storageKey, JSON.stringify({ form: copy, savedAt: new Date().toISOString() }));
      setSavedAt(new Date());
    } catch (e) { setSavedAt('error'); }
  };
  const clearDraft = () => { try { localStorage.removeItem(storageKey); } catch (e) {} setRestored(null); };
  const discardDraft = () => { clearDraft(); setForm(initial); setSavedAt(null); };
  return { form, setForm, restored, savedAt, saveDraft, clearDraft, discardDraft };
};

// After a failed save, bring the first invalid control into view.
const pfScrollToFirstError = () => setTimeout(() => {
  const el = document.querySelector('[aria-invalid="true"], [data-pf-err="true"]');
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (el.focus) el.focus({ preventScroll: true });
}, 30);

const PfHeader = ({ title, backLabel, onBack, onCancel, onDraft, onSave, saveLabel, savedAt, errorCount }) => (
  <div style={{ marginBottom: 20 }}>
    <BackLink onClick={onBack} label={backLabel} />
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: DS.text, margin: 0, letterSpacing: '-0.4px' }}>{title}</h1>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {errorCount > 0 && (
          <span role="alert" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: DS.danger, fontWeight: 500, marginRight: 4 }}>
            <Icon name="alert" size={13} />{errorCount === 1 ? '1 field needs attention' : `${errorCount} fields need attention`}
          </span>
        )}
        {savedAt && errorCount === 0 && (
          <span aria-live="polite" style={{ fontSize: 12.5, color: savedAt === 'error' ? DS.danger : DS.muted, marginRight: 4 }}>
            {savedAt === 'error' ? 'Draft could not be saved' : `Draft saved ${savedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`}
          </span>
        )}
        <Btn variant="secondary" onClick={onCancel}>Cancel</Btn>
        <Btn variant="secondary" onClick={onDraft} style={{ background: DS.surface }}>Save as draft</Btn>
        <Btn variant="primary" icon="check" onClick={onSave}>{saveLabel}</Btn>
      </div>
    </div>
  </div>
);

const PfDraftBanner = ({ restored, onDiscard }) => {
  if (!restored || !restored.savedAt) return null;
  const when = new Date(restored.savedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', marginBottom: 16, borderRadius: 10, background: DS.accentLight, border: `1px solid ${DS.accentBorder}`, fontSize: 13, color: DS.sub }}>
      <Icon name="file" size={15} color={DS.accent} />
      <span style={{ flex: 1 }}>Restored your draft from {when}.</span>
      <button type="button" onClick={onDiscard} style={{ background: 'none', border: 'none', color: DS.accent, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Discard draft</button>
    </div>
  );
};

// Two-column page grid; collapses to one column on narrower screens.
const PfColumns = ({ left, right }) => (
  <>
    <style>{`.pf-cols{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:20px;align-items:start}
      .pf-col{display:flex;flex-direction:column;gap:20px;min-width:0}
      @media (max-width:1180px){.pf-cols{grid-template-columns:minmax(0,1fr)}}`}</style>
    <div className="pf-cols">
      <div className="pf-col">{left}</div>
      <div className="pf-col">{right}</div>
    </div>
  </>
);

const PfCard = ({ title, children, aside }) => (
  <Card>
    <div style={{ padding: '20px 22px 6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: DS.text, margin: 0, letterSpacing: '-0.2px' }}>{title}</h2>
        {aside}
      </div>
      {children}
    </div>
  </Card>
);

const PfSubhead = ({ children }) => (
  <div style={{ fontSize: 14.5, fontWeight: 600, color: DS.text, margin: '6px 0 12px' }}>{children}</div>
);

const PfGrid = ({ cols = '1fr 1fr', children }) => (
  <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '0 14px' }}>{children}</div>
);

// Read-only, system-assigned value (IDs, generated usernames).
const PfAuto = ({ value }) => (
  <Input value={value} readOnly tabIndex={-1} style={{ background: DS.surface, color: DS.muted, cursor: 'default' }} />
);

// Dialling-code select fused to the number input, as one control.
const PfPhone = ({ code, number, onCode, onNumber, invalid, placeholder = '7700 900123', label = 'Phone number' }) => {
  const [focused, setFocused] = React.useState(false);
  const line = invalid ? DS.dangerBorder : DS.border;
  return (
    <div onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={{
      display: 'flex', alignItems: 'stretch', borderRadius: 8, overflow: 'hidden',
      border: `1px solid ${invalid ? DS.dangerBorder : focused ? DS.accent : DS.border}`,
      boxShadow: focused ? `0 0 0 3px ${DS.accentLight}` : 'none',
      background: invalid ? DS.dangerBg : DS.bg, transition: 'border-color 0.12s, box-shadow 0.12s',
    }}>
      <div style={{ position: 'relative', flexShrink: 0, borderRight: `1px solid ${line}`, background: invalid ? 'transparent' : DS.surface }}>
        <select aria-label={`${label} country code`} value={code} onChange={e => onCode(e.target.value)} style={{
          appearance: 'none', border: 'none', background: 'transparent', height: '100%',
          padding: '9px 28px 9px 12px', fontSize: 13.5, color: DS.sub, cursor: 'pointer', outline: 'none', fontFamily: 'inherit',
        }}>
          {PF_DIAL_CODES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <div style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', color: DS.faint, pointerEvents: 'none', display: 'flex' }}>
          <Icon name="chevron_d" size={13} />
        </div>
      </div>
      <input type="tel" aria-label={label} aria-invalid={invalid ? 'true' : undefined} value={number}
        onChange={e => onNumber(e.target.value)} placeholder={placeholder} style={{
          flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent',
          padding: '9px 12px', fontSize: 13.5, color: DS.text, fontFamily: 'inherit',
        }} />
    </div>
  );
};

// "Upload file | chosen-name" control. Size + type are checked here; the file's
// metadata (not its bytes) is what the record keeps.
const PfFile = ({ accept, fileName, thumb, onPick, onClear, maxMB, placeholder = 'No file chosen', invalid, label = 'file' }) => {
  const ref = React.useRef(null);
  const pick = e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (maxMB && f.size > maxMB * 1048576) { onPick(null, `That file is ${pfFmtSize(f.size)} — the limit is ${maxMB} MB.`); return; }
    if (accept) {
      const ok = accept.split(',').map(s => s.trim().toLowerCase()).some(a =>
        a.startsWith('.') ? f.name.toLowerCase().endsWith(a) : a.endsWith('/*') ? f.type.startsWith(a.slice(0, -1)) : f.type === a);
      if (!ok) { onPick(null, 'That file type isn’t accepted here.'); return; }
    }
    onPick(f, '');
  };
  return (
    <div data-pf-err={invalid ? 'true' : undefined} style={{
      display: 'flex', alignItems: 'stretch', borderRadius: 8, overflow: 'hidden',
      border: `1px solid ${invalid ? DS.dangerBorder : DS.border}`, background: invalid ? DS.dangerBg : DS.bg,
    }}>
      <button type="button" onClick={() => ref.current && ref.current.click()} style={{
        padding: '9px 14px', border: 'none', borderRight: `1px solid ${invalid ? DS.dangerBorder : DS.border}`,
        background: DS.surface, fontSize: 13, fontWeight: 500, color: DS.sub, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit',
      }}>Upload file</button>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px' }}>
        {thumb && <img src={thumb} alt="" style={{ width: 24, height: 24, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />}
        <span style={{ fontSize: 13.5, color: fileName ? DS.text : DS.faint, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fileName || placeholder}</span>
      </div>
      {fileName && onClear && (
        <button type="button" aria-label={`Remove ${label}`} onClick={onClear} style={{ padding: '0 10px', border: 'none', background: 'transparent', color: DS.faint, cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
          <Icon name="x" size={14} />
        </button>
      )}
      <input ref={ref} type="file" accept={accept} onChange={pick} style={{ display: 'none' }} />
    </div>
  );
};

const PfSwitch = ({ on, onChange, label, hint }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} style={{
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '6px 0', marginBottom: 6,
    background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
  }}>
    <Toggle on={on} />
    <span style={{ minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 13.5, color: DS.text, fontWeight: 500 }}>{label}</span>
      {hint && <span style={{ display: 'block', fontSize: 11.5, color: DS.faint, marginTop: 1 }}>{hint}</span>}
    </span>
  </button>
);

const PfChips = ({ options, selected, onToggle, invalid }) => (
  <div data-pf-err={invalid ? 'true' : undefined} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
    {options.map(opt => {
      const on = selected.includes(opt);
      return (
        <button key={opt} type="button" aria-pressed={on} onClick={() => onToggle(opt)} style={{
          padding: '6px 12px', borderRadius: 20, cursor: 'pointer', fontSize: 13, fontWeight: 500, fontFamily: 'inherit',
          border: `1px solid ${on ? DS.accentBorder : invalid ? DS.dangerBorder : DS.border}`,
          background: on ? DS.accentLight : DS.bg, color: on ? DS.accent : DS.sub,
          display: 'inline-flex', alignItems: 'center', gap: 6,
        }}>{on && <Icon name="check" size={13} color={DS.accent} strokeWidth={2.5} />}{opt}</button>
      );
    })}
  </div>
);

// Shared "Emergency contact" block (student + teacher).
const PfEmergency = ({ form, set, show, errs }) => (
  <>
    <PfSubhead>Emergency contact</PfSubhead>
    <PfGrid cols="1fr 1fr 1.2fr">
      <Field label="Name" error={show && errs.emergencyName}>
        <Input value={form.emergencyName} onChange={e => set('emergencyName', e.target.value)} placeholder="Enter a full name"
          invalid={show && !!errs.emergencyName} aria-invalid={show && errs.emergencyName ? 'true' : undefined} style={pfInvalidBg(show && errs.emergencyName)} />
      </Field>
      <Field label="Relationship">
        <Select value={form.emergencyRelation} onChange={e => set('emergencyRelation', e.target.value)}>
          <option value="">Choose relationship</option>
          {PF_RELATIONS.map(r => <option key={r}>{r}</option>)}
        </Select>
      </Field>
      <Field label="Phone number" error={show && errs.emergencyPhone}>
        <PfPhone label="Emergency contact phone" code={form.emergencyCode} number={form.emergencyPhone}
          onCode={v => set('emergencyCode', v)} onNumber={v => set('emergencyPhone', v)} invalid={show && !!errs.emergencyPhone} placeholder="e.g. 7700 900123" />
      </Field>
    </PfGrid>
  </>
);

const pfEmergencyErrs = form => {
  const any = form.emergencyName.trim() || form.emergencyRelation || form.emergencyPhone.trim();
  return {
    emergencyName: any && !form.emergencyName.trim() ? 'Please tell us who to contact' : '',
    emergencyPhone: any && !form.emergencyPhone.trim() ? 'Phone number required' : !pfPhoneOk(form.emergencyPhone) ? 'Enter a valid phone number' : '',
  };
};

// Next sequential reference in a family (STU-26-0031, TCH-26-014), skipping any
// already issued.
const pfNextRef = (prefix, pad, existing) => {
  const yy = String(new Date().getFullYear()).slice(2);
  const used = new Set(existing.filter(Boolean));
  let n = existing.length + 1;
  let ref = `${prefix}-${yy}-${String(n).padStart(pad, '0')}`;
  while (used.has(ref)) { n++; ref = `${prefix}-${yy}-${String(n).padStart(pad, '0')}`; }
  return ref;
};

// ─── Add Student — single-page enrolment form ────────────────────────────────────
const STUDENT_FORM_INIT = () => ({
  firstName: '', lastName: '', gender: '', dob: '', photo: '', photoName: '',
  email: '', phoneCode: '+44', phone: '', address: '',
  emergencyName: '', emergencyRelation: '', emergencyCode: '+44', emergencyPhone: '',
  guardianName: '', guardianRelation: 'Mother', guardianEmail: '', guardianCode: '+44', guardianPhone: '',
  guardian2Name: '', guardian2Relation: 'Father', guardian2Code: '+44', guardian2Phone: '',
  altGuardianName: '', altGuardianRelation: 'Guardian', altGuardianCode: '+44', altGuardianPhone: '',
  year: '', enrolledOn: pfTodayISO(), previousSchool: '', subjects: [], classIds: [],
  interests: '', senSupport: false, senDetails: '', medicalAlert: false, medicalDetails: '', notes: '',
  createLogin: true, notify: true,
});

const EnrolStudentPage = () => {
  const store = useAdminStore();
  const draft = usePfDraft('addStudent', STUDENT_FORM_INIT());
  const { form, setForm } = draft;
  const [touched, setTouched] = React.useState(false);
  const [fileErr, setFileErr] = React.useState('');
  const [showAllClasses, setShowAllClasses] = React.useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggle = (k, v) => setForm(f => ({ ...f, [k]: f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v] }));
  usePageTrail([{ label: 'Add student' }]);

  const studentRef = React.useMemo(() => pfNextRef('STU', 4, store.students.map(s => s.studentNumber)), [store.students]);
  const under13 = window.isUnderThirteen ? window.isUnderThirteen({ dob: form.dob, year: form.year }) : false;
  const takenUsernames = React.useMemo(() => new Set(store.students.map(s => s.account && s.account.username).filter(Boolean)), [store.students]);
  const username = React.useMemo(() => (form.firstName.trim() && form.lastName.trim() && window.genUsername)
    ? window.genUsername(form.firstName, form.lastName, new Set(takenUsernames)) : '', [form.firstName, form.lastName, takenUsernames]);

  const errs = {
    firstName: !form.firstName.trim() ? 'First name is required' : '',
    lastName: !form.lastName.trim() ? 'Last name is required' : '',
    email: !pfEmailOk(form.email) ? 'Enter a valid email address' : '',
    phone: !pfPhoneOk(form.phone) ? 'Enter a valid phone number' : '',
    photo: fileErr,
    ...pfEmergencyErrs(form),
    guardianEmail: !pfEmailOk(form.guardianEmail) ? 'Enter a valid email address'
      : (form.createLogin && under13 && !form.guardianEmail.trim()) ? 'Required for under-13s — the parent completes account setup' : '',
    guardianPhone: !pfPhoneOk(form.guardianPhone) ? 'Enter a valid phone number' : '',
    guardian2Phone: !pfPhoneOk(form.guardian2Phone) ? 'Enter a valid phone number' : '',
    altGuardianPhone: !pfPhoneOk(form.altGuardianPhone) ? 'Enter a valid phone number' : '',
    year: !form.year ? 'Select a year group' : '',
    subjects: form.subjects.length === 0 ? 'Select at least one subject' : '',
  };
  const errorCount = Object.values(errs).filter(Boolean).length;
  const show = touched;
  const bad = k => show && !!errs[k];
  const aria = k => (bad(k) ? 'true' : undefined);

  // Classes for the chosen year group first; "Show all" lifts the filter.
  const yearNo = (form.year.match(/\d+/) || [])[0];
  const liveClasses = store.classes.filter(c => c.status !== 'archived');
  const yearClasses = yearNo ? liveClasses.filter(c => new RegExp(`\\b${yearNo}\\b`).test(c.group || '')) : liveClasses;
  const visibleClasses = (showAllClasses || !yearNo) ? liveClasses : yearClasses;

  const onPhoto = (file, err) => {
    setFileErr(err || '');
    if (!file) return;
    pfDownscaleImage(file).then(data => {
      if (!data) { setFileErr('That image couldn’t be read — try a JPG or PNG.'); return; }
      setForm(f => ({ ...f, photo: data, photoName: file.name }));
    });
  };

  const saveDraft = () => { setTouched(false); draft.saveDraft(); };
  const cancel = () => adminNav('students');

  const submit = () => {
    setTouched(true);
    if (errorCount) { pfScrollToFirstError(); return; }
    const first = form.firstName.trim(), last = form.lastName.trim();
    const teacherNames = [...new Set(form.classIds.map(id => (store.classes.find(c => c.id === id) || {}).teacher).filter(Boolean))];
    const guardians = [
      { role: 'primary', relation: form.guardianRelation, name: form.guardianName.trim(), email: form.guardianEmail.trim(), phone: pfJoinPhone(form.guardianCode, form.guardianPhone) },
      { role: 'secondary', relation: form.guardian2Relation, name: form.guardian2Name.trim(), email: '', phone: pfJoinPhone(form.guardian2Code, form.guardian2Phone) },
      { role: 'alternative', relation: form.altGuardianRelation, name: form.altGuardianName.trim(), email: '', phone: pfJoinPhone(form.altGuardianCode, form.altGuardianPhone) },
    ].filter(g => g.name || g.phone || g.email);
    const account = (form.createLogin && username && window.synthEmail) ? {
      status: under13 ? 'invited' : 'pending', setupMethod: 'pending',
      username, syntheticEmail: window.synthEmail(username), underThirteen: under13, consentRecorded: false,
      createdVia: 'single', provisionedOn: pfTodayISO(), claimCode: 'BM-' + (window.RAND ? window.RAND(4) : Math.random().toString(36).slice(2, 6).toUpperCase()),
    } : null;
    const record = {
      firstName: first, lastName: last, name: `${first} ${last}`, studentNumber: studentRef,
      gender: form.gender, dob: form.dob, photo: form.photo || '',
      email: form.email.trim(), phone: pfJoinPhone(form.phoneCode, form.phone), address: form.address.trim(),
      emergencyContact: form.emergencyName.trim() ? { name: form.emergencyName.trim(), relation: form.emergencyRelation, phone: pfJoinPhone(form.emergencyCode, form.emergencyPhone) } : null,
      // Primary guardian stays on the flat fields every existing screen reads.
      guardianName: form.guardianName.trim(), guardianRelation: form.guardianRelation,
      guardianEmail: form.guardianEmail.trim(), guardianPhone: pfJoinPhone(form.guardianCode, form.guardianPhone),
      guardians,
      year: form.year, enrolledOn: form.enrolledOn, previousSchool: form.previousSchool.trim(),
      subjects: form.subjects, classIds: form.classIds,
      interests: form.interests.trim(),
      senSupport: form.senSupport, senDetails: form.senSupport ? form.senDetails.trim() : '',
      medicalAlert: form.medicalAlert, medicalDetails: form.medicalAlert ? form.medicalDetails.trim() : '',
      notes: form.notes.trim(), welcomeEmail: form.notify,
      attendance: 100, hw: 0, status: 'active',
      teacher: teacherNames.join(' / ') || '—', lastSeen: 'Just enrolled',
    };
    if (account) record.account = account;
    store.addStudent(record);
    draft.clearDraft();
    adminNav('students');
  };

  const guardianRow = (label, sub, prefix, withEmail) => (
    <div style={{ display: 'grid', gridTemplateColumns: '150px minmax(0,1fr) minmax(0,1fr)', gap: '0 14px', alignItems: 'start' }}>
      <div style={{ paddingTop: 26 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: DS.text }}>{label}</div>
        {sub && <div style={{ fontSize: 12, color: DS.muted, marginTop: 2 }}>{sub}</div>}
        <div style={{ marginTop: 8 }}>
          <Select aria-label={`${label} relationship`} value={form[prefix + 'Relation']} onChange={e => set(prefix + 'Relation', e.target.value)}
            style={{ padding: '6px 30px 6px 10px', fontSize: 12.5 }}>
            {PF_RELATIONS.map(r => <option key={r}>{r}</option>)}
          </Select>
        </div>
      </div>
      <div>
        <Field label="Name">
          <Input value={form[prefix + 'Name']} onChange={e => set(prefix + 'Name', e.target.value)} placeholder="Enter guardian name" />
        </Field>
        {withEmail && (
          <Field label="Email" error={bad('guardianEmail') && errs.guardianEmail} hint="Welcome email, reports and account recovery go here">
            <Input type="email" value={form.guardianEmail} onChange={e => set('guardianEmail', e.target.value)} placeholder="parent@email.com"
              invalid={bad('guardianEmail')} aria-invalid={aria('guardianEmail')} style={pfInvalidBg(bad('guardianEmail'))} />
          </Field>
        )}
      </div>
      <Field label="Phone" error={bad(prefix + 'Phone') && errs[prefix + 'Phone']}>
        <PfPhone label={`${label} phone`} code={form[prefix + 'Code']} number={form[prefix + 'Phone']}
          onCode={v => set(prefix + 'Code', v)} onNumber={v => set(prefix + 'Phone', v)} invalid={bad(prefix + 'Phone')} placeholder="Enter phone number" />
      </Field>
    </div>
  );

  const left = (<>
    <PfCard title="Personal information">
      <PfGrid cols="1fr 1fr">
        <Field label="First name" required error={bad('firstName') && errs.firstName}>
          <Input value={form.firstName} onChange={e => set('firstName', e.target.value)} placeholder="First name"
            invalid={bad('firstName')} aria-invalid={aria('firstName')} style={pfInvalidBg(bad('firstName'))} />
        </Field>
        <Field label="Last name" required error={bad('lastName') && errs.lastName}>
          <Input value={form.lastName} onChange={e => set('lastName', e.target.value)} placeholder="Last name"
            invalid={bad('lastName')} aria-invalid={aria('lastName')} style={pfInvalidBg(bad('lastName'))} />
        </Field>
      </PfGrid>
      <PfGrid cols="1fr 1fr 1fr">
        <Field label="Gender">
          <Select value={form.gender} onChange={e => set('gender', e.target.value)}>
            <option value="">Select…</option>
            {PF_GENDERS.map(g => <option key={g}>{g}</option>)}
          </Select>
        </Field>
        <Field label="Date of birth" hint={under13 && form.dob ? 'Under 13 — parental consent applies' : null}>
          <Input type="date" value={form.dob} onChange={e => set('dob', e.target.value)} />
        </Field>
        <Field label="Student ID" hint="Auto-generated">
          <PfAuto value={studentRef} />
        </Field>
      </PfGrid>
      <Field label="Profile photo" error={bad('photo') && errs.photo} hint="Upload a clear photo (JPG/PNG, max 2 MB)">
        <PfFile label="photo" accept="image/jpeg,image/png" maxMB={2} fileName={form.photoName} thumb={form.photo}
          placeholder="No photo chosen" invalid={!!fileErr} onPick={onPhoto}
          onClear={() => { setFileErr(''); setForm(f => ({ ...f, photo: '', photoName: '' })); }} />
      </Field>
    </PfCard>

    <PfCard title="Contact information">
      <PfGrid cols="1.2fr 1fr">
        <Field label="Email address" error={bad('email') && errs.email} hint={!bad('email') ? 'Only if the student has their own' : null}>
          <Input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="student@email.com"
            invalid={bad('email')} aria-invalid={aria('email')} style={pfInvalidBg(bad('email'))} />
        </Field>
        <Field label="Phone number" error={bad('phone') && errs.phone}>
          <PfPhone code={form.phoneCode} number={form.phone} onCode={v => set('phoneCode', v)} onNumber={v => set('phone', v)} invalid={bad('phone')} />
        </Field>
      </PfGrid>
      <Field label="Address">
        <Input value={form.address} onChange={e => set('address', e.target.value)} placeholder="Street, town, postcode" />
      </Field>
      <PfEmergency form={form} set={set} show={show} errs={errs} />
    </PfCard>

    <PfCard title="Parent / guardian info">
      {guardianRow('Primary guardian', 'Main contact', 'guardian', true)}
      {guardianRow('Second guardian', null, 'guardian2', false)}
      {guardianRow('Alternative guardian', '(if any)', 'altGuardian', false)}
    </PfCard>

    <PfCard title="Subjects & classes">
      <Field label="Subjects" required error={bad('subjects') && errs.subjects}>
        <PfChips options={SUBJECT_LIST} selected={form.subjects} onToggle={s => toggle('subjects', s)} invalid={bad('subjects')} />
      </Field>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: DS.sub }}>
          Classes {form.classIds.length > 0 && <span style={{ color: DS.accent }}>· {form.classIds.length} selected</span>}
        </span>
        {yearNo && (
          <button type="button" onClick={() => setShowAllClasses(v => !v)} style={{ background: 'none', border: 'none', color: DS.accent, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
            {showAllClasses ? `Only Year ${yearNo} classes` : `Showing Year ${yearNo} · show all`}
          </button>
        )}
      </div>
      {!yearNo && <div style={{ fontSize: 12, color: DS.faint, marginBottom: 8 }}>Pick a year group to narrow this list.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8, marginBottom: 16 }}>
        {visibleClasses.length === 0 && <div style={{ fontSize: 13, color: DS.muted }}>No classes for this year group yet.</div>}
        {visibleClasses.map(c => {
          const on = form.classIds.includes(c.id);
          const color = subjectColor(c.name);
          const full = c.students >= c.capacity && !on;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => !full && toggle('classIds', c.id)} disabled={full} style={{
              display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: full ? 'not-allowed' : 'pointer',
              padding: '10px 12px', borderRadius: 9, opacity: full ? 0.5 : 1, fontFamily: 'inherit',
              border: `1px solid ${on ? color : DS.border}`, background: on ? color + '0F' : DS.bg,
            }}>
              <div style={{
                width: 18, height: 18, borderRadius: 5, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: `1.5px solid ${on ? color : DS.borderDark}`, background: on ? color : 'transparent',
              }}>{on && <Icon name="check" size={12} color="#fff" strokeWidth={3} />}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: DS.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                <div style={{ fontSize: 11.5, color: DS.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.group} · {c.day} {c.time}</div>
              </div>
              <span style={{ fontSize: 11, color: full ? DS.danger : DS.faint, fontWeight: 500 }}>{c.students}/{c.capacity}</span>
            </button>
          );
        })}
      </div>
    </PfCard>
  </>);

  const right = (<>
    <PfCard title="Administration">
      <Field label="Login username" hint={form.createLogin ? (username ? 'Auto-generated from the name' : 'Generated once a name is entered') : 'No login will be created'}>
        <PfAuto value={form.createLogin ? (username || '—') : '—'} />
      </Field>
      <PfSwitch on={form.createLogin} onChange={v => set('createLogin', v)} label="Create student login"
        hint={under13 ? 'Under 13: the parent gets the setup link' : 'Student claims the account with a printed slip'} />
      <PfSwitch on={form.notify} onChange={v => set('notify', v)} label="Email guardian a welcome message" hint="Sent to the primary guardian's email" />
    </PfCard>

    <PfCard title="Academic information">
      <Field label="Year group" required error={bad('year') && errs.year}>
        <Select value={form.year} onChange={e => set('year', e.target.value)} invalid={bad('year')} aria-invalid={aria('year')} style={pfInvalidBg(bad('year'))}>
          <option value="">Select year…</option>
          {YEAR_GROUPS.map(y => <option key={y}>{y}</option>)}
        </Select>
      </Field>
      <Field label="Enrolment date">
        <Input type="date" value={form.enrolledOn} onChange={e => set('enrolledOn', e.target.value)} />
      </Field>
      <Field label="Current / previous school">
        <Input value={form.previousSchool} onChange={e => set('previousSchool', e.target.value)} placeholder="e.g. Roundhay School" />
      </Field>
    </PfCard>

    <PfCard title="Additional information">
      <Field label="Hobbies / interests">
        <Textarea value={form.interests} onChange={e => set('interests', e.target.value)} placeholder="e.g. Football, chess, robotics" style={{ minHeight: 70 }} />
      </Field>
      <PfSwitch on={form.senSupport} onChange={v => set('senSupport', v)} label="Special educational needs (SEN) support" />
      {form.senSupport && (
        <Field>
          <Textarea value={form.senDetails} onChange={e => set('senDetails', e.target.value)} placeholder="Needs, EHCP status and any adjustments teachers should make" style={{ minHeight: 64 }} />
        </Field>
      )}
      <PfSwitch on={form.medicalAlert} onChange={v => set('medicalAlert', v)} label="Medical condition alert" />
      {form.medicalAlert && (
        <Field>
          <Textarea value={form.medicalDetails} onChange={e => set('medicalDetails', e.target.value)} placeholder="e.g. Allergic to peanuts — carries an EpiPen" style={{ minHeight: 64 }} />
        </Field>
      )}
      <Field label="Notes" hint="Scheduling notes or anything else staff should know">
        <Textarea value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Optional notes about this student…" style={{ minHeight: 64 }} />
      </Field>
    </PfCard>
  </>);

  return (
    <div style={{ ...pageFrame(), maxWidth: 1320 }}>
      <PfHeader title="Add new student" backLabel="Students" onBack={cancel} onCancel={cancel}
        onDraft={saveDraft} onSave={submit} saveLabel="Save & add student"
        savedAt={draft.savedAt} errorCount={show ? errorCount : 0} />
      <PfDraftBanner restored={draft.restored} onDiscard={draft.discardDraft} />
      <PfColumns left={left} right={right} />
    </div>
  );
};

// Academic step — subject enrolment + class picker, shared by enrol + profile edit.
const SUBJECT_LIST = ['Mathematics','Further Maths','Physics','Chemistry','Biology','Science','English','English Literature','History','Geography','Computer Science'];

const AcademicStep = ({ form, touched, err, classes, onToggleSubject, onToggleClass }) => (
  <>
    <FlowSection icon="book" title="Subject Enrolment" />
    {touched && err && err.subjects && <div style={{ fontSize:11.5, color:DS.danger, marginBottom:10 }}>{err.subjects}</div>}
    <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:24 }}>
      {SUBJECT_LIST.map(sub => {
        const on = form.subjects.includes(sub);
        return (
          <button key={sub} onClick={() => onToggleSubject(sub)} style={{
            padding:'7px 13px', borderRadius:20, cursor:'pointer', fontSize:13, fontWeight:500,
            border:`1px solid ${on ? DS.accentBorder : DS.border}`,
            background: on ? DS.accentLight : DS.bg, color: on ? DS.accent : DS.sub,
            display:'inline-flex', alignItems:'center', gap:6,
          }}>
            {on && <Icon name="check" size={13} color={DS.accent} strokeWidth={2.5} />}{sub}
          </button>
        );
      })}
    </div>

    <FlowSection icon="users" title="Class Enrolment" />
    <div style={{ fontSize:12.5, color:DS.muted, marginBottom:12 }}>Choose which classes to enrol this student in.</div>
    <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:10 }}>
      {classes.map(c => {
        const on = form.classIds.includes(c.id);
        const color = subjectColor(c.name);
        const full = c.students >= c.capacity && !on;
        return (
          <button key={c.id} onClick={() => !full && onToggleClass(c.id)} disabled={full} style={{
            display:'flex', alignItems:'center', gap:11, textAlign:'left', cursor: full ? 'not-allowed' : 'pointer',
            padding:'12px 14px', borderRadius:10, opacity: full ? 0.5 : 1,
            border:`1px solid ${on ? color : DS.border}`, background: on ? color + '0F' : DS.bg,
          }}>
            <div style={{
              width:20, height:20, borderRadius:6, flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center',
              border:`1.5px solid ${on ? color : DS.borderDark}`, background: on ? color : 'transparent',
            }}>{on && <Icon name="check" size={13} color="#fff" strokeWidth={3} />}</div>
            <div style={{ minWidth:0, flex:1 }}>
              <div style={{ fontSize:13, fontWeight:600, color:DS.text }}>{c.name}</div>
              <div style={{ fontSize:11.5, color:DS.muted }}>{c.group} · {c.day} {c.time}</div>
            </div>
            <span style={{ fontSize:11, color: full ? DS.danger : DS.faint, fontWeight:500 }}>{c.students}/{c.capacity}</span>
          </button>
        );
      })}
    </div>
  </>
);

// ─── Student full profile — viewable + editable ──────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════
//  Student profile — full analytics dashboard
//  The reports / tracking / homework stores key students by their own ids, so
//  rather than fragile cross-store joins the rich profile analytics are DERIVED
//  from the student id with the same deterministic seededRand() used for class
//  figures (stable across renders). Real store data — classes, subjects, guardian,
//  account, attendance/hw/score and name-matched invoices — is used wherever it
//  links cleanly; the trends, submissions, reports, lessons, meetings, reviews and
//  timeline below are synthesised but internally consistent with those figures.
// ═══════════════════════════════════════════════════════════════════════════════

const ANALYTICS_MONTHS = ['Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'];

// score → GCSE number grade (9–1), or A-Level letter (A*–E) for Year 12/13.
const scoreToGrade = (score, alevel) => {
  if (alevel) return score>=90?'A*':score>=80?'A':score>=70?'B':score>=60?'C':score>=50?'D':'E';
  return score>=90?'9':score>=80?'8':score>=72?'7':score>=64?'6':score>=56?'5':score>=48?'4':score>=40?'3':'2';
};
const gradeColour = score => score>=75?DS.success:score>=55?DS.warning:DS.danger;
const hwBadge = s => s==='Marked'?'success':s==='Late'?'warning':s==='Missing'?'danger':'info';
const capWord = s => s ? String(s).charAt(0).toUpperCase()+String(s).slice(1).replace(/[-_]/g,' ') : s;
const studentAge = dob => { const d=new Date(dob); if(isNaN(d))return ''; const t=new Date('2026-06-27'); let a=t.getFullYear()-d.getFullYear(); if(t.getMonth()<d.getMonth()||(t.getMonth()===d.getMonth()&&t.getDate()<d.getDate()))a--; return a; };
const fmtBirthday = dob => { const d=new Date(dob); return isNaN(d)?(dob||'—'):d.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}); };

const HW_TITLE_BANK = ['Practice Paper','Topic Quiz','Consolidation Set','Past-Paper Questions','Revision Worksheet','End-of-Unit Test','Mixed Problems','Extended Writing Task'];
const LESSON_TOPIC_BANK = {
  Mathematics:['Quadratic equations','Simultaneous equations','Trigonometry','Differentiation','Vectors','Probability'],
  'Further Maths':['Complex numbers','Matrices','Polar coordinates','Hyperbolic functions','Proof by induction'],
  Physics:['Kinematics','Electric fields','Waves & optics','Nuclear decay','Circular motion'],
  Chemistry:['Bonding & structure','Rates of reaction','Organic mechanisms','Electrolysis','Equilibria'],
  Biology:['Cell structure','Genetics','Homeostasis','Ecosystems','Enzyme kinetics'],
  Science:['Forces & motion','Chemical reactions','Cells & organisms','Energy transfer','The periodic table'],
  English:['Macbeth — Act 1','Unseen poetry','Persuasive writing','An Inspector Calls','Language analysis'],
  'English Literature':['Macbeth — themes','Power & conflict poetry','A Christmas Carol','Unseen prose'],
  'Computer Science':['Algorithms','Data representation','Boolean logic','Networks','Iteration in Python'],
  Geography:['Coastal landscapes','Urbanisation','Tectonic hazards','River processes','Ecosystems'],
  History:['Weimar Germany','The Cold War','Medicine through time','Elizabethan England'],
  French:['Le passé composé','La famille','Les vacances','Speaking practice'],
  Spanish:['El pretérito','Mi rutina','El medio ambiente','Speaking practice'],
  Economics:['Price elasticity','Market failure','Fiscal policy','Supply & demand'],
  Business:['Cash-flow forecasts','The marketing mix','Stakeholders','Break-even analysis'],
};
const topicsFor = subj => LESSON_TOPIC_BANK[subj] || LESSON_TOPIC_BANK[(subj||'').replace(/^(GCSE|A-Level)\s+/,'')] || ['Topic review','Exam technique','Consolidation','Assessment feedback','New unit'];
const REVIEW_BANK = [
  'Consistently well-prepared and fully engaged in lessons — a pleasure to teach.',
  'Has a secure grasp of the fundamentals and is now building real exam confidence.',
  'Effort has improved noticeably this term; the upward trend is encouraging.',
  'Capable of excellent work but needs to be more consistent with homework deadlines.',
  'An excellent contributor to class discussion who works well in group tasks.',
  'Making steady progress; would benefit from a little more independent revision.',
  'A thoughtful, methodical worker who responds positively to feedback.',
];
const TARGET_BANK = [
  'Complete weekly past-paper questions under timed conditions.',
  'Review exam command words carefully before each assessment.',
  'Show full working so no method marks are dropped.',
  'Attend the fortnightly support session to consolidate weaker topics.',
  'Keep a topic-by-topic revision tracker and review it weekly.',
  'Read around the subject beyond the specification to stretch further.',
];

// Build a stable, comprehensive analytics picture for one student.
const studentAnalytics = (student, enrolledClasses) => {
  const rnd = seededRand((student.id || student.name || 'x') + 'profile');
  const pick = arr => arr[Math.floor(rnd()*arr.length)] || arr[0];
  // Attainment comes from assessment RESULTS through the one score selector
  // (decision #50) — the profile no longer invents a score. `base` only seeds the
  // extras that are still synthesised (effort ratings, the homework feed) and
  // falls back to 70 for a pupil with no results yet.
  const S = window.allAcesScores ? window.allAcesScores.getStudentScoreSeries(student.id) : { attainment: [], homework: [], attainmentAvg: null };
  const attainment = S.attainmentAvg;
  const base = attainment != null ? attainment : 70, hwBase = student.hw || 75, attBase = student.attendance || 92;
  const alevel = /1[23]/.test(student.year || '');
  const subjects = (student.subjects && student.subjects.length) ? student.subjects : ['General Studies'];
  const teacherFor = subj => {
    const key = (subj||'').toLowerCase().split(' ')[0];
    const cls = enrolledClasses.find(c => (c.name||'').toLowerCase().includes(key));
    return (cls && cls.teacher) || (enrolledClasses[0] && enrolledClasses[0].teacher) || 'Centre staff';
  };

  // Trend = the pupil's actual results in date order, beside each paper's class average.
  const classAvgFor = (e) => {
    const a = window.allAcesScores ? window.allAcesScores.classAssessments(e.classId).find(x => x.id === e.assessmentId) : null;
    return a && a.classAvgPct != null ? a.classAvgPct : null;
  };
  const trend = S.attainment.map(e => e.pct);
  const trendLabels = S.attainment.map(e => new Date(e.date + 'T00:00:00').toLocaleDateString('en-GB', { day:'numeric', month:'short' }));
  const cohort = S.attainment.map(e => classAvgFor(e) ?? e.pct);
  const attendanceByMonth = ANALYTICS_MONTHS.map(() => Math.max(60, Math.min(100, Math.round(attBase + (rnd()-0.5)*14))));

  // One row per class the pupil is enrolled in, from that class's results.
  // Predicted + target are the teacher's stored judgement (decision #28,
  // allAcesTargets) — never derived from a score. "On track" IS derived: the latest
  // result's indicative grade is at or above the target (v_student_progress).
  const subjectRows = (enrolledClasses.length ? enrolledClasses : subjects.map(s => ({ id:null, name:s, teacher:teacherFor(s) }))).map(c => {
    const pts = c.id ? S.attainment.filter(e => e.classId === c.id).map(e => e.pct) : [];
    const score = pts.length ? pts[pts.length - 1] : null;
    const tgt = c.id && window.allAcesTargets ? window.allAcesTargets.get(student.id, c.id) : null;
    const level = c.id && window.allAcesTargets ? window.allAcesTargets.levelForClass(c, student) : (alevel ? 'A-Level' : 'GCSE');
    const G = window.allAcesGrades;
    const indicative = score != null && G ? G.pctToGrade(score, { level }) : null;
    const order = G ? G.gradesFor({ level }) : [];
    const onTrack = (indicative && tgt && tgt.target && order.includes(tgt.target)) ? order.indexOf(indicative) <= order.indexOf(tgt.target) : null;
    return { name: String(c.name || '').replace(/^(GCSE|A-?Level)\s+/i, '') || c.name, teacher: c.teacher || 'Centre staff', score,
      predicted: (tgt && tgt.predicted) || null, target: (tgt && tgt.target) || null, indicative,
      effort: 60+Math.round(rnd()*38), spark: pts, onTrack };
  });

  const hwPool = hwBase>=85?['Marked','Marked','Marked','Marked','Late']:hwBase>=60?['Marked','Marked','Late','Marked','Missing']:['Marked','Late','Missing','Missing','Late'];
  const homework = Array.from({length:7},(_,i)=>{
    const subj = pick(subjects);
    const status = i===0?'Pending':pick(hwPool);
    const score = (status==='Missing'||status==='Pending')?null:Math.max(30,Math.min(100,Math.round(base+(rnd()-0.4)*26)));
    return { id:i, title:`${pick(HW_TITLE_BANK)} — ${pick(topicsFor(subj))}`, subject:subj, set:(i+1)*4+Math.floor(rnd()*4), status, score };
  });

  const periods = ['Autumn Term 2025','Spring Term 2026','Summer Term 2026'];
  const dates = ['12 Dec 2025','6 Apr 2026','24 Jun 2026'];
  const reports = subjects.slice(0,3).map((s,i)=>({
    id:i, subject:s, teacher:teacherFor(s), period:periods[i%3], type:i===0?'Termly Progress':'Quick Update',
    date:dates[i%3], predicted:(subjectRows[i] && subjectRows[i].predicted) || '—',
    status:(i===2&&rnd()>0.6)?'Draft':'Published', summary:pick(REVIEW_BANK),
  }));

  const days = ['Mon','Tue','Wed','Thu','Fri'];
  const lessons = Array.from({length:6},(_,i)=>{
    const subj = pick(subjects);
    return { id:i, date:`${24-i*3} ${i<2?'Jun':'May'}`, day:pick(days), subject:subj, topic:pick(topicsFor(subj)),
      attendance: i===0?'Present':(attBase>=90?pick(['Present','Present','Present','Late']):pick(['Present','Present','Late','Absent'])),
      participation: pick(['High','High','Good','Good','Fair']) };
  });

  const meetings = [
    { id:0, type:"Parents' Evening", date:'18 Mar 2026', status:'Completed', who:`${student.guardianName||'Guardian'} · ${teacherFor(subjects[0])}`, note:'Reviewed progress and agreed a revision plan ahead of the mock exams.' },
    { id:1, type:'Progress Review', date:'2 May 2026', status:'Completed', who:teacherFor(subjects[0]), note:pick(REVIEW_BANK) },
    { id:2, type:"Parents' Evening", date:'9 Jul 2026', status:'Scheduled', who:`${student.guardianName||'Guardian'} · Form tutor`, note:'End-of-year review and discussion of next-year options.' },
  ];

  const reviews = subjectRows.slice(0,3).map((s,i)=>({ id:i, teacher:s.teacher, subject:s.name, date:['Jun 2026','May 2026','Apr 2026'][i%3], rating:Math.max(3,Math.min(5,Math.round(s.effort/20))), comment:pick(REVIEW_BANK) }));

  const targets = (()=>{ const pool=[...TARGET_BANK], out=[]; while(out.length<3&&pool.length) out.push(pool.splice(Math.floor(rnd()*pool.length),1)[0]); return out; })();

  const ratings = {
    Behaviour: Math.max(50,Math.min(99,70+Math.round(rnd()*28))),
    Effort: Math.max(40,Math.min(99,hwBase+Math.round((rnd()-0.3)*16))),
    Participation: Math.max(45,Math.min(99,60+Math.round(rnd()*38))),
    Homework: Math.max(20,Math.min(100,hwBase)),
    Confidence: Math.max(40,Math.min(98,base+Math.round((rnd()-0.4)*20))),
  };

  // The overall grade is only ever the INDICATIVE bucket of the attainment average;
  // predicted and target grades are per class, set by each teacher.
  const indicativeGrade = attainment != null ? scoreToGrade(attainment, alevel) : '—';
  const targetsSet = subjectRows.filter(r => r.target).length;
  const engagement = Math.round((attBase + hwBase + ratings.Participation)/3);

  const lastResult = S.attainment[S.attainment.length - 1];
  const timeline = [
    { icon:'clip', color:DS.accent, text:`Submitted “${homework[1].title}”`, when:'2 days ago' },
    { icon:'graduation', color:DS.success, text:`Attended ${lessons[0].subject} — ${lessons[0].topic}`, when:'3 days ago' },
    reports[0] && { icon:'file', color:DS.warning, text:`${reports[0].subject} progress report published`, when:'1 week ago' },
    lastResult && { icon:'chart', color:DS.info, text:`Scored ${lastResult.pct}% (${lastResult.marks}/${lastResult.max}) in ${lastResult.subject} — ${lastResult.title}`, when:new Date(lastResult.date + 'T00:00:00').toLocaleDateString('en-GB', { day:'numeric', month:'short' }) },
    { icon:'message', color:DS.accent, text:`Message sent to ${student.guardianName||'guardian'}`, when:'2 weeks ago' },
  ].filter(Boolean);

  return { trend, trendLabels, cohort, attendanceByMonth, subjectRows, homework, reports, lessons, meetings, reviews, ratings, targets, indicativeGrade, targetsSet, engagement, timeline, alevel, attainment, homeworkAvg: S.homeworkAvg };
};

// Circular progress gauge — the headline attainment/grade dial.
const GaugeRing = ({ value, label, sub, color = DS.accent, size = 108, stroke = 10 }) => {
  const r = (size-stroke)/2, c = 2*Math.PI*r;
  const off = c*(1 - Math.max(0,Math.min(100,value))/100);
  return (
    <div style={{ position:'relative', width:size, height:size, flexShrink:0 }}>
      <svg width={size} height={size}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={DS.border} strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`} />
      </svg>
      <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center' }}>
        <span style={{ fontSize:26, fontWeight:700, color:DS.text, lineHeight:1 }}>{label}</span>
        {sub && <span style={{ fontSize:11, color:DS.muted, marginTop:3 }}>{sub}</span>}
      </div>
    </div>
  );
};

const RatingBar = ({ label, value }) => {
  const c = value>=75?DS.success:value>=55?DS.warning:DS.danger;
  return (
    <div style={{ marginBottom:11 }}>
      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:5 }}>
        <span style={{ fontSize:12.5, color:DS.sub }}>{label}</span>
        <span style={{ fontSize:12.5, fontWeight:600, color:DS.text }}>{value}%</span>
      </div>
      <div style={{ height:7, background:DS.surface, borderRadius:4, overflow:'hidden' }}>
        <div style={{ width:`${value}%`, height:'100%', background:c, borderRadius:4 }} />
      </div>
    </div>
  );
};

const StarRow = ({ n }) => (
  <span style={{ display:'inline-flex', gap:2 }}>
    {[1,2,3,4,5].map(i => <Icon key={i} name="star" size={13} color={i<=n?DS.warning:DS.borderDark} />)}
  </span>
);

const ChartLegend = ({ items }) => (
  <div style={{ display:'flex', gap:16, marginTop:10, justifyContent:'center' }}>
    {items.map(([label,color]) => (
      <span key={label} style={{ display:'flex', alignItems:'center', gap:6, fontSize:12, color:DS.muted }}>
        <span style={{ width:10, height:10, borderRadius:3, background:color }} />{label}
      </span>
    ))}
  </div>
);

// ── Shared profile-detail layout primitives ──────────────────────────────────
// The student, teacher and class detail pages all share one layout: a fixed
// full-height shell with a hero card up top, a fixed 336px facts aside on the
// left, and a right pane whose underline tab strip switches scrolling panels.
const ProfileTabStrip = ({ tabs, active, onChange }) => (
  <div style={{ flexShrink:0, display:'flex', gap:2, borderBottom:`1px solid ${DS.border}`, overflowX:'auto' }}>
    {tabs.map(t => {
      const on = active === t.id;
      return (
        <button key={t.id} onClick={() => onChange(t.id)} style={{
          display:'inline-flex', alignItems:'center', gap:7, padding:'11px 14px',
          border:'none', background:'none', cursor:'pointer', whiteSpace:'nowrap',
          fontSize:13, fontWeight:on?600:500, color:on?DS.accent:DS.muted,
          borderBottom:`2px solid ${on?DS.accent:'transparent'}`, marginBottom:-1,
        }}>
          <Icon name={t.icon} size={15} color={on?DS.accent:DS.faint} />{t.label}
        </button>
      );
    })}
  </div>
);

// Compact label/value rows for the left aside cards.
const profileFacts = list => list.filter(Boolean).map(([l,v]) => (
  <div key={l} style={{ display:'flex', justifyContent:'space-between', padding:'8px 0', borderBottom:`1px solid ${DS.border}`, fontSize:13, gap:12 }}>
    <span style={{ color:DS.muted, flexShrink:0 }}>{l}</span>
    <span style={{ color:DS.text, fontWeight:500, textAlign:'right', minWidth:0, wordBreak:'break-word' }}>{v}</span>
  </div>
));

const profileKpiTile = (label, value, color) => (
  <div key={label} style={{ padding:'12px 14px', background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:10 }}>
    <div style={{ fontSize:21, fontWeight:700, color:color||DS.text, lineHeight:1.1 }}>{value}</div>
    <div style={{ fontSize:11.5, color:DS.muted, marginTop:3 }}>{label}</div>
  </div>
);

// The full read-only analytics dashboard (shown when the profile is not being edited).
const StudentAnalyticsView = ({ student, enrolledClasses, role = 'admin' }) => {
  const store = useAdminStore();
  const isTeacher = role === 'teacher';   // teachers see the profile read-only, minus Fees + Account
  const A = React.useMemo(() => studentAnalytics(student, enrolledClasses), [student.id, enrolledClasses.length]);
  const subjects = student.subjects || [];
  const teachers = [...new Set(enrolledClasses.map(c => c.teacher).filter(Boolean))];
  // Read the account off THIS component's live store copy (it owns the reset / temp-PIN
  // / revoke mutations). useAdminStore is per-component state with no cross-notify, so
  // the parent's `student` prop wouldn't reflect those writes until a remount.
  const account = (store.students.find(s => s.id === student.id) || student).account || {};
  // Fees come from the ONE invoice ledger (window.invLedgerRows) — joined on the
  // student's id, never matched by name, and with status derived exactly as the
  // Invoices page derives it.
  const invoices = (window.invLedgerRows ? window.invLedgerRows(r => r.studentIds.includes(student.id)) : [])
    .map(r => ({ number: r.number, plan: r.classes.join(', ') || 'Tuition', amount: r.totals.total, outstanding: r.totals.outstanding,
      due: r.totals.nextDue ? r.totals.nextDue.dueDate : null, status: r.status }));
  const notStarted = !enrolledClasses.length && !(window.studentAttainment(student) != null || student.attendance || student.hw);
  const span2 = { gridColumn:'1 / -1' };

  const [tab, setTab] = React.useState('attainment');
  // While this profile is open, the header's "Raise a concern" is pre-filled with
  // this pupil (teachers and admins alike).
  React.useEffect(() => {
    window.__concernContext = { subjectType: 'student', studentId: student.id };
    return () => { window.__concernContext = null; };
  }, [student.id]);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetInfo, setResetInfo] = React.useState(null);   // { code, url } of the freshly issued link
  const [pinOpen, setPinOpen] = React.useState(false);
  const [pin, setPin] = React.useState('');
  const [pinTouched, setPinTouched] = React.useState(false);
  const [revokeOpen, setRevokeOpen] = React.useState(false);

  // ── Account / sign-in facts, derived from the claim model ──
  const under13     = !!account.underThirteen;
  const setupLbl    = (window.SETUP_LABEL && window.SETUP_LABEL[account.setupMethod]) || capWord(account.setupMethod || account.dailyMethod || '—');
  const centreCode  = (window.centreCodeFor && window.centreCodeFor()) || (typeof ONB_CENTRE !== 'undefined' && ONB_CENTRE.code) || '—';
  const resetTarget = under13 ? (student.guardianEmail || 'the guardian email on file') : (account.syntheticEmail || student.email || 'the student email on file');
  const copy = txt => { try { navigator.clipboard.writeText(String(txt)); } catch (e) {} };

  // Students pick their own PIN/password/QR when they CLAIM their account, and the
  // secret is never stored — so an admin "reset" can't reveal or set it. Instead it
  // re-issues a fresh one-time claim link (under-13 → guardian) so they choose a new
  // one, exactly mirroring first sign-up. A temporary PIN is the in-person fallback.
  const issueReset = () => {
    const code  = 'BM-' + (window.RAND ? window.RAND(4) : Math.random().toString(36).slice(2,6).toUpperCase());
    const token = window.genToken ? window.genToken('tok') : ('tok-' + Math.random().toString(36).slice(2,10));
    store.updateStudent(student.id, { account: { ...account, status:'pending', setupMethod:'pending', tempCredential:false, claimCode:code, inviteToken:token, resetOn:(new Date()).toISOString().slice(0,10) } });
    setResetInfo({ code, url:'https://app.tutoros.app/claim/' + code });
    setResetOpen(true);
  };
  const saveTempPin = () => {
    setPinTouched(true);
    if (!/^\d{6}$/.test(pin)) return;
    store.updateStudent(student.id, { account: { ...account, status:'active', setupMethod:'pin', tempCredential:true } });
    setPinOpen(false); setPin(''); setPinTouched(false);
  };
  const revoke = () => { store.updateStudent(student.id, { account: { ...account, status:'invited' } }); setRevokeOpen(false); };

  // Aside fact rows + KPI tiles come from the shared profile-layout primitives.
  const facts = profileFacts, kpiTile = profileKpiTile;
  // Account rows with an optional copy button.
  const acctRow = (label, value, copyVal) => (
    <div key={label} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, padding:'9px 0', borderBottom:`1px solid ${DS.border}`, fontSize:13 }}>
      <span style={{ color:DS.muted, flexShrink:0 }}>{label}</span>
      <span style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
        <span style={{ color:DS.text, fontWeight:500, textAlign:'right', wordBreak:'break-word' }}>{value}</span>
        {copyVal ? <button onClick={() => copy(copyVal)} title="Copy" style={{ background:'none', border:'none', cursor:'pointer', color:DS.faint, padding:2, display:'flex', flexShrink:0 }}><Icon name="copy" size={14} /></button> : null}
      </span>
    </div>
  );
  const TABS = [
    { id:'attainment', label:'Attainment',         icon:'chart' },
    { id:'attendance', label:'Attendance',         icon:'calendar' },
    { id:'homework',   label:'Homework',           icon:'clip' },
    { id:'reports',    label:'Reports',            icon:'file' },
    { id:'classes',    label:'Classes',            icon:'book' },
    { id:'fees',       label:'Fees',               icon:'invoice' },
    { id:'account',    label:'Account',            icon:'lock' },
    // DSL / centre-admin only: everything logged about this child, in one place.
    { id:'safeguarding', label:'Safeguarding',     icon:'shield' },
  ];
  // Layer 1 of the header trail — the profile page itself owns layer 0 (the
  // student's name), this adds the tab you're reading inside it.
  usePageTrail([{ label: (TABS.find(t => t.id === tab) || {}).label }], 1);
  const gridCols = { display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)', gap:18, alignItems:'start' };

  // ── LEFT (fixed): the most-referenced identity info, kept to hand while the
  //    right-hand tabs scroll independently. ──
  const aside = (
    <aside style={{ width:336, flexShrink:0, overflow:'auto', display:'flex', flexDirection:'column', gap:16, paddingTop:2, paddingRight:2, paddingBottom:24 }}>
      <Card title="Contact Details" icon="user" accent={DS.info}>
        <div style={{ padding:'4px 20px 12px' }}>
          {facts([
            ['Year', student.year],
            ['Date of birth', fmtBirthday(student.dob)],
            student.dob && ['Age', studentAge(student.dob)+' years'],
            ['Email', student.email || '—'],
            ['Phone', student.phone || '—'],
            ['Address', student.address || '—'],
            ['Last seen', student.lastSeen || '—'],
          ])}
        </div>
      </Card>

      <Card title="Guardian" icon="users" accent="#DB2777">
        <div style={{ padding:'4px 20px 14px' }}>
          {facts([
            ['Name', student.guardianName || '—'],
            ['Relationship', student.guardianRelation || '—'],
            ['Email', student.guardianEmail || '—'],
            ['Phone', student.guardianPhone || '—'],
            student.notes && ['Notes', student.notes],
          ])}
          {(student.guardianEmail || student.guardianPhone) && (
            <div style={{ display:'flex', gap:8, marginTop:12 }}>
              <Btn variant="secondary" small icon="mail" style={{ flex:1, justifyContent:'center' }}>Email</Btn>
              <Btn variant="secondary" small icon="phone" style={{ flex:1, justifyContent:'center' }}>Call</Btn>
            </div>
          )}
        </div>
      </Card>
    </aside>
  );

  // Data tabs are empty for a provisioned-but-not-enrolled student; Account & Access
  // (and Fees) stay live — that's exactly where you'd (re)send their claim link.
  const notStartedEmpty = (
    <Card>
      <EmptyState icon="clock" title="This student hasn't started yet"
        message={`${student.firstName || studentName(student) || 'This student'} has an account but isn't enrolled in any classes yet, so there's no activity to analyse. Use the Account & Access tab to (re)send their claim link.`} />
    </Card>
  );

  // ── Tab 1 · Attainment ──
  const tabAttainment = (
    <div style={gridCols}>
      <Card title="Attainment overview" icon="chart" accent={DS.accent} style={span2}>
        <div style={{ padding:'20px 24px', display:'flex', gap:28, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:10 }}>
            <GaugeRing value={A.attainment||0} label={A.indicativeGrade} sub={A.attainment == null ? 'No results yet' : 'Indicative'} color={A.attainment == null ? DS.faint : gradeColour(A.attainment)} />
            <Badge variant={student.status==='at-risk'?'danger':'success'}>{student.status==='at-risk'?'Needs support':'On track'}</Badge>
          </div>
          <div style={{ flex:1, minWidth:260, display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(118px,1fr))', gap:12 }}>
            {kpiTile('Attendance', (student.attendance||0)+'%', (student.attendance||0)<80?DS.danger:DS.success)}
            {kpiTile('Homework', (student.hw||0)+'%', (student.hw||0)<50?DS.danger:DS.success)}
            {kpiTile('Attainment', A.attainment == null ? '—' : A.attainment+'%', A.attainment == null ? DS.faint : A.attainment<60?DS.danger:DS.success)}
            {kpiTile('Homework avg', A.homeworkAvg == null ? '—' : A.homeworkAvg+'%', DS.info)}
            {kpiTile('Engagement', A.engagement+'%', DS.info)}
            {kpiTile('Targets set', `${A.targetsSet}/${A.subjectRows.length}`, A.targetsSet < A.subjectRows.length ? DS.warning : DS.success)}
          </div>
        </div>
      </Card>

      <Card title="Subject Performance" icon="book" accent="#7C3AED" style={span2} subtitle={`Teacher-set predicted and target grades, and the recent trend, across ${A.subjectRows.length} subject${A.subjectRows.length===1?'':'s'}`}>
        <Table cols={['Subject','Teacher','Latest','Predicted','Target','Trend','Status']}
          rows={A.subjectRows.map(s => [
            <span style={{ display:'flex', alignItems:'center', gap:9 }}><span style={{ width:9, height:9, borderRadius:3, background:subjectColor(s.name), flexShrink:0 }} /><span style={{ fontSize:13, fontWeight:600, color:DS.text }}>{s.name}</span></span>,
            <span style={{ fontSize:13, color:DS.muted }}>{s.teacher}</span>,
            <ScorePill score={s.score} />,
            s.predicted ? <span style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>{s.predicted}</span> : <span style={{ fontSize:12, color:DS.faint }}>Not set</span>,
            s.target ? <span style={{ fontSize:13, color:DS.muted }}>{s.target}</span> : <span style={{ fontSize:12, color:DS.faint }}>Not set</span>,
            s.spark.length >= 2 ? <Sparkline data={s.spark} color={subjectColor(s.name)} width={84} height={26} /> : <span style={{ fontSize:12, color:DS.faint }}>—</span>,
            s.onTrack == null ? <StatusPill tone="neutral">{s.score == null ? 'No results' : 'No target'}</StatusPill> : <StatusPill status={s.onTrack?'On track':'Below target'} tone={s.onTrack?'positive':'warning'} />,
          ])} />
      </Card>

      <Card title="Attainment Trend" icon="trending_up" accent={DS.info} subtitle="Assessment results vs the class average">
        <div style={{ padding:'16px 18px' }}>
          {A.trend.length >= 2 ? (
            <>
              <LineChart labels={A.trendLabels} height={196} series={[{ label:'Student %', data:A.trend, color:DS.accent }, { label:'Class avg %', data:A.cohort, color:DS.faint }]} />
              <ChartLegend items={[['Student',DS.accent],['Class average',DS.faint]]} />
            </>
          ) : (
            <div style={{ padding:'36px 0', textAlign:'center', fontSize:13, color:DS.muted }}>
              {A.trend.length ? 'One result so far — a trend needs at least two.' : 'No assessment results yet.'}
            </div>
          )}
        </div>
      </Card>
      <Card title="Performance & Effort" icon="star" accent={DS.accent}>
        <div style={{ padding:'18px 22px' }}>
          {Object.entries(A.ratings).map(([k,v]) => <RatingBar key={k} label={k} value={v} />)}
        </div>
      </Card>

      <Card title="Targets & Next Steps" icon="flag" accent={DS.success} style={span2}>
        <div style={{ padding:'16px 22px', display:'flex', flexDirection:'column', gap:12 }}>
          {A.targets.map((t,i) => (
            <div key={i} style={{ display:'flex', gap:11, alignItems:'flex-start' }}>
              <div style={{ width:22, height:22, borderRadius:'50%', background:DS.successBg, color:DS.success, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, marginTop:1 }}><Icon name="check" size={13} /></div>
              <span style={{ fontSize:13, color:DS.sub, lineHeight:1.5 }}>{t}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Recent Activity" icon="clock" accent={DS.accent} style={span2}>
        <div style={{ padding:'18px 22px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:'14px 28px' }}>
          {A.timeline.map((e,i) => (
            <div key={i} style={{ display:'flex', gap:11, alignItems:'flex-start' }}>
              <div style={{ width:30, height:30, borderRadius:'50%', background:e.color+'18', color:e.color, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name={e.icon} size={15} /></div>
              <div style={{ minWidth:0 }}>
                <div style={{ fontSize:13, color:DS.sub, lineHeight:1.4 }}>{e.text}</div>
                <div style={{ fontSize:11.5, color:DS.faint, marginTop:2 }}>{e.when}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );

  // ── Tab 2 · Attendance ──
  const tabAttendance = (
    <div style={gridCols}>
      <Card title="Attendance by Month" icon="calendar" accent={DS.success} style={span2} actions={<span style={{ fontSize:12, color:DS.muted }}>{student.attendance}% avg</span>}>
        <div style={{ padding:'16px 18px' }}>
          <BarChart labels={ANALYTICS_MONTHS} data={A.attendanceByMonth} color={DS.success} height={220} />
        </div>
      </Card>
      <Card title="Recent Lessons" icon="calendar" accent="#0D9488" style={span2}>
        <Table cols={['Date','Subject','Topic','Attendance','Participation']}
          rows={A.lessons.map(l => [
            <span style={{ fontSize:13, color:DS.sub }}>{l.day} {l.date}</span>,
            <span style={{ fontSize:13, fontWeight:500, color:DS.text }}>{l.subject}</span>,
            <span style={{ fontSize:13, color:DS.muted }}>{l.topic}</span>,
            <StatusPill status={l.attendance} />,
            <span style={{ fontSize:13, color:DS.muted }}>{l.participation}</span>,
          ])} />
      </Card>
    </div>
  );

  // ── Tab 3 · Homework ──
  const tabHomework = (
    <div style={gridCols}>
      <Card title="Homework Submissions" icon="notebook_pen" accent="#0891B2" style={span2} actions={<span style={{ fontSize:12, color:DS.muted }}>{student.hw}% completion</span>}>
        <Table cols={['Assignment','Subject','Set','Status','Score']}
          rows={A.homework.map(h => [
            <span style={{ fontSize:13, fontWeight:500, color:DS.text }}>{h.title}</span>,
            <span style={{ fontSize:13, color:DS.muted }}>{h.subject}</span>,
            <span style={{ fontSize:12.5, color:DS.muted }}>{h.set}d ago</span>,
            <StatusPill status={h.status} tone={hwBadge(h.status)} />,
            h.score==null ? <span style={{ fontSize:13, color:DS.faint }}>—</span> : <ScorePill score={h.score} />,
          ])} />
      </Card>
    </div>
  );

  // ── Tab 4 · Reports & Feedback ──
  const tabReports = (
    <div style={gridCols}>
      <Card title="Reports & Feedback" icon="file" accent="#D97706" style={span2} actions={<Btn variant="secondary" small icon="plus" onClick={() => window.__navigate && window.__navigate(role, 'reports')}>New</Btn>}>
        <div>
          {A.reports.map((r,i) => (
            <div key={r.id} style={{ display:'flex', gap:12, padding:'13px 18px', borderBottom:i<A.reports.length-1?`1px solid ${DS.border}`:'none' }}>
              <div style={{ width:34, height:34, borderRadius:9, background:subjectColor(r.subject)+'18', color:subjectColor(r.subject), display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="file" size={16} /></div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}><span style={{ fontSize:13, fontWeight:600, color:DS.text }}>{r.subject}</span><Badge variant={r.status==='Published'?'success':'default'}>{r.status}</Badge></div>
                <div style={{ fontSize:11.5, color:DS.muted, margin:'2px 0 5px' }}>{r.period} · {r.teacher} · Predicted {r.predicted}</div>
                <div style={{ fontSize:12.5, color:DS.sub, lineHeight:1.45 }}>{r.summary}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Teacher Reviews" icon="star" accent="#DC2626">
        <div>
          {A.reviews.map((r,i) => (
            <div key={r.id} style={{ display:'flex', gap:12, padding:'13px 18px', borderBottom:i<A.reviews.length-1?`1px solid ${DS.border}`:'none' }}>
              <Avatar name={r.teacher} size={34} />
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8 }}><span style={{ fontSize:13, fontWeight:600, color:DS.text }}>{r.teacher}</span><StarRow n={r.rating} /></div>
                <div style={{ fontSize:11.5, color:DS.muted, margin:'2px 0 5px' }}>{r.subject} · {r.date}</div>
                <div style={{ fontSize:12.5, color:DS.sub, lineHeight:1.45 }}>{r.comment}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Parents' Evenings & Meetings" icon="message" accent="#DB2777">
        <div>
          {A.meetings.map((m,i) => (
            <div key={m.id} style={{ display:'flex', gap:12, padding:'13px 18px', borderBottom:i<A.meetings.length-1?`1px solid ${DS.border}`:'none' }}>
              <div style={{ width:34, height:34, borderRadius:9, background:DS.accentLight, color:DS.accent, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="calendar" size={16} /></div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:'flex', alignItems:'center', gap:8 }}><span style={{ fontSize:13, fontWeight:600, color:DS.text }}>{m.type}</span><Badge variant={m.status==='Completed'?'success':'info'}>{m.status}</Badge></div>
                <div style={{ fontSize:11.5, color:DS.muted, margin:'2px 0 5px' }}>{m.date} · {m.who}</div>
                <div style={{ fontSize:12.5, color:DS.sub, lineHeight:1.45 }}>{m.note}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );

  // ── Tab 5 · Classes ──
  const tabClasses = (
    <div style={gridCols}>
      <Card title={`Enrolled Classes · ${enrolledClasses.length}`} icon="users" accent={DS.accent} style={span2} subtitle={teachers.length?teachers.join(', '):undefined}>
        <div style={{ padding:'16px 18px' }}>
          {enrolledClasses.length ? (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(280px,1fr))', gap:10 }}>
              {enrolledClasses.map(c => (
                <button key={c.id} onClick={() => isTeacher ? (window.__navigate && window.__navigate('teacher','classes')) : adminNav('class_detail', c.id)} style={{ display:'flex', alignItems:'center', gap:11, padding:'10px 12px', border:`1px solid ${DS.cardBorder}`, borderRadius:10, background:DS.bg, cursor:'pointer', textAlign:'left', width:'100%' }}>
                  <div style={{ width:34, height:34, borderRadius:9, background:subjectColor(c.name)+'18', color:subjectColor(c.name), display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="book" size={16} /></div>
                  <div style={{ flex:1, minWidth:0 }}><div style={{ fontSize:13, fontWeight:600, color:DS.text, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{c.name}</div><div style={{ fontSize:11.5, color:DS.muted }}>{c.group} · {c.teacher}</div></div>
                  <span style={{ fontSize:11.5, color:DS.muted, whiteSpace:'nowrap' }}>{c.day} {c.time}</span>
                </button>
              ))}
            </div>
          ) : <span style={{ fontSize:13, color:DS.faint }}>Not enrolled in any classes.</span>}
        </div>
      </Card>
    </div>
  );

  // ── Tab 6 · Fees & Invoices ──
  const tabFees = (
    <div style={gridCols}>
      <Card title="Fees & Invoices" icon="invoice" accent="#16A34A" style={span2} actions={<Btn variant="secondary" small icon="invoice" onClick={() => adminNav('invoices')}>Open billing</Btn>}>
        <div>
          {invoices.length ? invoices.map((inv,i) => (
            <div key={i} style={{ display:'flex', alignItems:'center', gap:12, padding:'13px 20px', borderBottom:i<invoices.length-1?`1px solid ${DS.border}`:'none' }}>
              <div style={{ width:34, height:34, borderRadius:9, background:'#16A34A18', color:'#16A34A', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="invoice" size={16} /></div>
              <div style={{ flex:1, minWidth:0 }}><div style={{ fontSize:13.5, fontWeight:600, color:DS.text }}>{inv.plan}</div><div style={{ fontSize:11.5, color:DS.muted }}>{inv.number}{inv.due ? ` · next due ${inv.due}` : ''}{inv.outstanding > 0 && inv.status !== 'void' ? ` · £${inv.outstanding} outstanding` : ''}</div></div>
              <span style={{ fontSize:14, fontWeight:700, color:DS.text }}>£{inv.amount}</span>
              <Badge variant={inv.status==='paid'?'success':inv.status==='overdue'?'danger':inv.status==='void'?'default':'warning'}>{capWord(inv.status)}</Badge>
            </div>
          )) : <EmptyState icon="invoice" title="No invoices on record" message="When this student is added to a billing plan their invoices will appear here." />}
        </div>
      </Card>
    </div>
  );

  // ── Tab 7 · Account & Access ──
  const tabAccount = (
    <div style={gridCols}>
      <Card style={span2}>
        <div style={{ padding:'14px 18px', display:'flex', gap:12, alignItems:'flex-start' }}>
          <div style={{ width:30, height:30, borderRadius:8, background:DS.accentLight, color:DS.accent, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="shield" size={16} /></div>
          <div style={{ fontSize:12.5, color:DS.sub, lineHeight:1.55 }}>
            Students set their own PIN, password or QR sign-in when they claim their account, so the secret can't be viewed or typed here. Resetting re-issues their one-time claim link{under13?' (sent to the guardian for under-13s)':''}, or you can set a temporary PIN for an in-person reset.
          </div>
        </div>
      </Card>

      <Card title="Account" icon="user" accent={DS.muted}>
        <div style={{ padding:'4px 20px 14px' }}>
          {acctRow('Status', <Badge variant={account.status==='active'?'success':account.status==='pending'?'warning':account.status==='invited'?'info':'default'}>{capWord(account.status||'Unknown')}</Badge>)}
          {account.tempCredential ? acctRow('Sign-in', <Badge variant="warning">Temporary PIN — must change</Badge>) : acctRow('Sign-in method', setupLbl)}
          {acctRow('Username', account.username || '—', account.username)}
          {acctRow('Login', account.syntheticEmail || student.email || '—', account.syntheticEmail || student.email)}
          {acctRow('Centre code', centreCode, centreCode!=='—'?centreCode:null)}
          {under13 ? acctRow('Under 13', 'Yes — guardian-managed') : null}
          {account.consentRecorded!=null ? acctRow('Consent', account.consentRecorded?'Recorded':'Pending') : null}
          {account.claimCode ? acctRow('Claim code', account.claimCode, account.claimCode) : null}
          {account.activatedOn ? acctRow('Activated', account.activatedOn) : (account.provisionedOn ? acctRow('Provisioned', account.provisionedOn) : null)}
        </div>
      </Card>

      <Card title="Sign-in & recovery" icon="lock" accent={DS.accent}>
        <div style={{ padding:'16px 20px', display:'flex', flexDirection:'column', gap:14 }}>
          <div>
            <Btn variant="primary" icon="send" onClick={issueReset} style={{ width:'100%', justifyContent:'center' }}>Send / print reset link</Btn>
            <div style={{ fontSize:12, color:DS.muted, marginTop:6, lineHeight:1.5 }}>Re-issue a one-time claim link{under13?' to the guardian':''} so they pick a new PIN, password or QR.</div>
          </div>
          <div>
            <Btn variant="secondary" icon="pin" onClick={() => { setPin(''); setPinTouched(false); setPinOpen(true); }} style={{ width:'100%', justifyContent:'center' }}>Set a temporary PIN</Btn>
            <div style={{ fontSize:12, color:DS.muted, marginTop:6, lineHeight:1.5 }}>For in-person resets — they change it on next sign-in.</div>
          </div>
          <div style={{ borderTop:`1px solid ${DS.border}`, paddingTop:14 }}>
            <Btn variant="secondary" icon="lock" onClick={() => setRevokeOpen(true)} style={{ width:'100%', justifyContent:'center', color:DS.danger, borderColor:DS.dangerBorder }}>Revoke access</Btn>
            <div style={{ fontSize:12, color:DS.muted, marginTop:6, lineHeight:1.5 }}>Disables sign-in; restore any time with a new link.</div>
          </div>
        </div>
      </Card>
    </div>
  );

  const tabBody = { attainment:tabAttainment, attendance:tabAttendance, homework:tabHomework, reports:tabReports, classes:tabClasses };
  // Safeguarding tab — the child's concern chronology (Communications.jsx
  // StudentConcernsPanel over the one lifted comms store). Never on a teacher's view.
  const tabSafeguarding = window.StudentConcernsPanel
    ? <window.StudentConcernsPanel comms={window.__comms} studentId={student.id} studentName={studentName(student)} />
    : null;
  const panel = tab==='account' ? tabAccount
    : tab==='fees' ? tabFees
    : tab==='safeguarding' ? tabSafeguarding
    : (notStarted ? notStartedEmpty : tabBody[tab]);

  // ── RIGHT: tab strip + the active tab, scrolling on its own ──
  const main = (
    <main style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      <ProfileTabStrip tabs={TABS.filter(t => !(isTeacher && (t.id === 'fees' || t.id === 'account' || t.id === 'safeguarding')))} active={tab} onChange={setTab} />
      <div style={{ flex:1, overflow:'auto', paddingTop:16, paddingRight:2, paddingBottom:24 }}>
        {panel}
      </div>
    </main>
  );

  // ── Reset / temp-PIN / revoke modals ──
  const modals = (
    <>
      <Modal open={resetOpen} onClose={() => setResetOpen(false)} icon="send" iconColor={DS.accent}
        title="Sign-in reset issued"
        subtitle={under13 ? `${student.firstName || studentName(student)}'s parent/guardian completes the reset` : `${studentName(student)} chooses a new way to sign in`}
        footer={<Btn variant="primary" onClick={() => setResetOpen(false)}>Done</Btn>}>
        <div style={{ fontSize:13, color:DS.sub, lineHeight:1.6, marginBottom:16 }}>
          A fresh one-time claim link has been generated and the account set back to <b>Pending setup</b>, so the old credential no longer works. {under13 ? 'Send the link to the guardian — consent stays recorded; they just set a new PIN.' : 'When opened, the student re-picks a PIN, password or QR sign-in.'}
        </div>
        {resetInfo && (<>
          <div style={{ display:'grid', gap:10 }}>
            <div style={{ padding:'12px 14px', background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:10 }}>
              <div style={{ fontSize:11, color:DS.faint, textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>One-time claim code</div>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:10 }}>
                <span style={{ fontFamily:"'JetBrains Mono', monospace", fontSize:18, fontWeight:700, letterSpacing:'1px', color:DS.text }}>{resetInfo.code}</span>
                <Btn variant="ghost" small icon="copy" onClick={() => copy(resetInfo.code)}>Copy</Btn>
              </div>
            </div>
            <div style={{ padding:'12px 14px', background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:10 }}>
              <div style={{ fontSize:11, color:DS.faint, textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>Claim link</div>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:10 }}>
                <span style={{ fontSize:12.5, color:DS.sub, wordBreak:'break-all' }}>{resetInfo.url}</span>
                <Btn variant="ghost" small icon="copy" onClick={() => copy(resetInfo.url)}>Copy</Btn>
              </div>
            </div>
            <div style={{ fontSize:12.5, color:DS.muted, display:'flex', alignItems:'center', gap:6 }}><Icon name="mail" size={14} color={DS.faint} />Will be sent to {resetTarget}</div>
          </div>
          <div style={{ display:'flex', gap:8, marginTop:16, flexWrap:'wrap' }}>
            <Btn variant="primary" icon="send" onClick={() => copy(resetInfo.url)}>Email link</Btn>
            <Btn variant="secondary" icon="print" onClick={() => window.print()}>Print slip</Btn>
            <Btn variant="secondary" icon="eye" onClick={() => window.__openClaim && window.__openClaim(resetInfo.code)}>Preview claim page</Btn>
          </div>
        </>)}
      </Modal>

      <Modal open={pinOpen} onClose={() => { setPinOpen(false); setPin(''); setPinTouched(false); }} icon="pin" iconColor={DS.warning}
        title="Set a temporary PIN"
        subtitle="For in-person resets — the student changes it on next sign-in"
        footer={<><Btn variant="ghost" onClick={() => { setPinOpen(false); setPin(''); setPinTouched(false); }}>Cancel</Btn><Btn variant="primary" icon="check" onClick={saveTempPin}>Set temporary PIN</Btn></>}>
        <div style={{ fontSize:13, color:DS.sub, lineHeight:1.6, marginBottom:14 }}>
          Read this 6-digit PIN to {studentName(student)}. They sign in with centre code <b>{centreCode}</b>, username <b>{account.username || '—'}</b> and this PIN, then set their own credential.
        </div>
        <Field label="Temporary 6-digit PIN" required error={pinTouched && !/^\d{6}$/.test(pin) ? 'Enter a 6-digit PIN' : ''}>
          <Input value={pin} onChange={e => setPin(e.target.value.replace(/\D/g,'').slice(0,6))} invalid={(pinTouched && !/^\d{6}$/.test(pin)) || undefined} placeholder="••••••" style={{ letterSpacing:'8px', fontFamily:"'JetBrains Mono', monospace" }} />
        </Field>
      </Modal>

      <Modal open={revokeOpen} onClose={() => setRevokeOpen(false)} icon="lock" iconColor={DS.danger}
        title="Revoke access?"
        subtitle={`${studentName(student)} will no longer be able to sign in`}
        footer={<><Btn variant="ghost" onClick={() => setRevokeOpen(false)}>Cancel</Btn><Btn variant="danger" icon="lock" onClick={revoke}>Revoke access</Btn></>}>
        <div style={{ fontSize:13, color:DS.sub, lineHeight:1.6 }}>
          This disables the account and sets it back to <b>Invited</b>. Their data is kept — issue a new reset link any time to restore access.
        </div>
      </Modal>
    </>
  );

  return (
    <>
      <div style={{ flex:1, display:'flex', gap:18, overflow:'hidden', minHeight:0, padding:`0 ${LAYOUT.gutter}px` }}>
        {aside}
        {main}
      </div>
      {modals}
    </>
  );
};

const StudentProfilePage = ({ role = 'admin' } = {}) => {
  const store = useAdminStore();
  const isTeacher = role === 'teacher';   // teacher = read-only, no Fees/Account, no Edit
  const id = adminParam();
  const student = store.students.find(s => s.id === id);
  const [editing, setEditing] = React.useState(false);
  const [form, setForm] = React.useState(null);

  React.useEffect(() => { if (student && !form) setForm({ ...student, subjects: student.subjects || [], classIds: student.classIds || [] }); }, [student]);

  // Students › <name> — the profile is a page inside the Students list, and the
  // teacher lens reaches the same screen from *their* students list.
  const backToList = () => isTeacher ? (window.__navigate && window.__navigate('teacher', 'students')) : adminNav('students');
  usePageTrail([{ label: student ? studentName(student) : 'Student', onClick: null }]);

  if (!student) return (
    <div style={pageFrame()}>
      <EmptyState icon="user" title="Student not found" message="This student may have been removed." action={<Btn variant="primary" onClick={() => adminNav('students')}>Back to Students</Btn>} />
    </div>
  );
  if (!form) return null;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggle = (k, v) => setForm(f => ({ ...f, [k]: f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v] }));

  const save = () => {
    const teacherNames = [...new Set(form.classIds.map(cid => store.classes.find(c => c.id === cid)?.teacher).filter(Boolean))];
    store.updateStudent(student.id, {
      ...form, name: `${form.firstName} ${form.lastName}`.trim(),
      teacher: teacherNames.join(' / ') || form.teacher || '—',
    });
    setEditing(false);
  };
  const cancel = () => { setForm({ ...student, subjects: student.subjects || [], classIds: student.classIds || [] }); setEditing(false); };

  const enrolledClasses = (form.classIds || []).map(cid => store.classes.find(c => c.id === cid)).filter(Boolean);

  const header = (
    <>
      <FlowHeader title={studentName(student)} subtitle={`${student.year} · ${(student.subjects||[]).join(', ') || 'No subjects'}`}
        onBack={backToList} backLabel={isTeacher ? 'My Students' : 'Students'} />
      <Card style={{ marginBottom: editing ? 20 : 16 }}>
        <div style={{ padding:'22px 24px', display:'flex', alignItems:'center', gap:18 }}>
          <Avatar name={studentName(student)} size={64} />
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:20, fontWeight:700, color:DS.text }}>{studentName(student)}</div>
            <div style={{ fontSize:13, color:DS.muted, marginTop:2 }}>{student.year} · {student.email || 'No email'}</div>
            <div style={{ marginTop:8 }}><Badge variant={student.status === 'at-risk' ? 'danger' : 'success'}>{student.status === 'at-risk' ? 'At risk' : 'Active'}</Badge></div>
          </div>
          <div style={{ display:'flex', gap:8 }}>
            {editing
              ? <><Btn variant="ghost" onClick={cancel}>Cancel</Btn><Btn variant="primary" icon="check" onClick={save}>Save Changes</Btn></>
              : <><Btn variant="secondary" icon="print" onClick={() => window.print()}>Print</Btn><Btn variant="secondary" icon="message" onClick={() => window.__navigate && window.__navigate(role, 'comms:messages')}>Message</Btn>{!isTeacher && <Btn variant="primary" icon="edit" onClick={() => setEditing(true)}>Edit Profile</Btn>}</>}
          </div>
        </div>
      </Card>
    </>
  );

  // View mode = fixed full-height shell: the banner and left aside stay put while
  // the right-hand tabs scroll on their own. Edit mode keeps the narrow form below.
  if (!editing) {
    return (
      <div style={{ ...pageFrame({ flush: true }), height:'calc(100vh - 52px)', display:'flex', flexDirection:'column', overflow:'hidden' }}>
        <div style={{ flexShrink:0, padding:`24px ${LAYOUT.gutter}px 0` }}>{header}</div>
        <StudentAnalyticsView key={student.id} student={student} enrolledClasses={enrolledClasses} role={role} />
      </div>
    );
  }

  return (
    <div style={pageFrame({ narrow: true })}>
      {header}
      {(<>
      <Card title="Personal Details" style={{ marginBottom:20 }}>
        <div style={{ padding:'20px 24px' }}>
          {editing ? (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 18px' }}>
              <Field label="First Name"><Input value={form.firstName} onChange={e => set('firstName', e.target.value)} /></Field>
              <Field label="Last Name"><Input value={form.lastName} onChange={e => set('lastName', e.target.value)} /></Field>
              <Field label="Date of Birth"><Input type="date" value={form.dob || ''} onChange={e => set('dob', e.target.value)} icon="calendar" /></Field>
              <Field label="Year Group"><Select value={form.year} onChange={e => set('year', e.target.value)}>{YEAR_GROUPS.map(y => <option key={y}>{y}</option>)}</Select></Field>
              <Field label="Email"><Input value={form.email || ''} onChange={e => set('email', e.target.value)} icon="mail" /></Field>
              <Field label="Phone"><Input value={form.phone || ''} onChange={e => set('phone', e.target.value)} icon="phone" /></Field>
              <Field label="Home Address" style={{ gridColumn:'1 / -1' }}><Input value={form.address || ''} onChange={e => set('address', e.target.value)} icon="pin" /></Field>
              <Field label="Status"><Select value={form.status} onChange={e => set('status', e.target.value)}><option value="active">Active</option><option value="at-risk">At risk</option></Select></Field>
            </div>
          ) : (
            [['Date of Birth', student.dob || '—'], ['Year Group', student.year], ['Email', student.email || '—'], ['Phone', student.phone || '—'], ['Home Address', student.address || '—'], ['Last Seen', student.lastSeen]].map(([l,v]) => (
              <div key={l} style={{ display:'flex', justifyContent:'space-between', padding:'10px 0', borderBottom:`1px solid ${DS.border}`, fontSize:13.5 }}>
                <span style={{ color:DS.muted }}>{l}</span><span style={{ color:DS.text, fontWeight:500 }}>{v}</span>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card title="Subjects & Classes" style={{ marginBottom:20 }}>
        <div style={{ padding:'20px 24px' }}>
            {editing ? (
              <AcademicStep form={form} touched={false} err={{}} classes={store.classes} onToggleSubject={s => toggle('subjects', s)} onToggleClass={c => toggle('classIds', c)} />
            ) : (<>
              <div style={{ fontSize:12, fontWeight:600, color:DS.muted, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:10 }}>Subjects</div>
              <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:24 }}>
                {(student.subjects || []).length ? student.subjects.map(s => <span key={s} style={{ fontSize:12.5, padding:'5px 11px', background:DS.accentLight, color:DS.accent, borderRadius:16, fontWeight:500 }}>{s}</span>) : <span style={{ fontSize:13, color:DS.faint }}>No subjects enrolled</span>}
              </div>
              <div style={{ fontSize:12, fontWeight:600, color:DS.muted, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:10 }}>Enrolled Classes</div>
              {enrolledClasses.length ? (
                <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                  {enrolledClasses.map(c => (
                    <div key={c.id} style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', border:`1px solid ${DS.cardBorder}`, borderRadius:10 }}>
                      <div style={{ width:36, height:36, borderRadius:9, background:subjectColor(c.name)+'18', color:subjectColor(c.name), display:'flex', alignItems:'center', justifyContent:'center' }}><Icon name="book" size={17} /></div>
                      <div style={{ flex:1 }}><div style={{ fontSize:13.5, fontWeight:600, color:DS.text }}>{c.name}</div><div style={{ fontSize:12, color:DS.muted }}>{c.group} · {c.teacher}</div></div>
                      <span style={{ fontSize:12, color:DS.muted }}>{c.day} {c.time}</span>
                    </div>
                  ))}
                </div>
              ) : <span style={{ fontSize:13, color:DS.faint }}>Not enrolled in any classes</span>}
            </>)}
        </div>
      </Card>

      <Card title="Guardian & Notes" style={{ marginBottom:20 }}>
        <div style={{ padding:'20px 24px' }}>
            {editing ? (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 18px' }}>
                <Field label="Guardian Name"><Input value={form.guardianName || ''} onChange={e => set('guardianName', e.target.value)} icon="user" /></Field>
                <Field label="Relationship"><Select value={form.guardianRelation || 'Mother'} onChange={e => set('guardianRelation', e.target.value)}>{['Mother','Father','Guardian','Grandparent','Other'].map(r => <option key={r}>{r}</option>)}</Select></Field>
                <Field label="Guardian Email"><Input value={form.guardianEmail || ''} onChange={e => set('guardianEmail', e.target.value)} icon="mail" /></Field>
                <Field label="Guardian Phone"><Input value={form.guardianPhone || ''} onChange={e => set('guardianPhone', e.target.value)} icon="phone" /></Field>
                <Field label="Notes" style={{ gridColumn:'1 / -1' }}><Textarea value={form.notes || ''} onChange={e => set('notes', e.target.value)} /></Field>
              </div>
            ) : (
              [['Guardian', student.guardianName || '—'], ['Relationship', student.guardianRelation || '—'], ['Guardian Email', student.guardianEmail || '—'], ['Guardian Phone', student.guardianPhone || '—'], ['Notes', student.notes || '—']].map(([l,v]) => (
                <div key={l} style={{ display:'flex', justifyContent:'space-between', padding:'10px 0', borderBottom:`1px solid ${DS.border}`, fontSize:13.5, gap:16 }}>
                  <span style={{ color:DS.muted, flexShrink:0 }}>{l}</span><span style={{ color:DS.text, fontWeight:500, textAlign:'right' }}>{v}</span>
                </div>
              ))
            )}
        </div>
      </Card>
      </>)}
    </div>
  );
};

// ─── Reports Page ───────────────────────────────────────────────────────────────
// Admin reports configuration lives in Reports.jsx (window.AdminReportsConfig),
// routed directly from index.html. Delegate here too as a safety net.
const AdminReportsPage = () => <AdminReportsConfig />;

// ─── Configurable-dimension combobox ────────────────────────────────────────────
// A <Select> of existing dimension values ({ id, name }) PLUS an inline "Add new…"
// option. Picking it swaps the select for a text input; on confirm we call onCreate
// (which persists the value to the store and returns its new id) then select it. So
// the admin can pick an existing value OR type a brand-new one that's saved and
// reusable for every future class.
const DimensionSelect = ({ options, value, onChange, onCreate, placeholder = 'Select…', invalid }) => {
  const [adding, setAdding] = React.useState(false);
  const [draft, setDraft] = React.useState('');

  const startAdd  = () => { setDraft(''); setAdding(true); };
  const cancelAdd = () => { setAdding(false); setDraft(''); };
  const confirm = () => {
    const name = draft.trim();
    if (!name) { cancelAdd(); return; }
    const id = onCreate(name);          // persists + returns id (existing or new)
    if (id) onChange(id);
    setAdding(false); setDraft('');
  };

  if (adding) {
    return (
      <div style={{ display:'flex', gap:8 }}>
        <Input
          autoFocus value={draft} onChange={e => setDraft(e.target.value)}
          placeholder="Type a new value…" style={{ flex:1 }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); confirm(); } if (e.key === 'Escape') cancelAdd(); }}
        />
        <Btn variant="primary" icon="check" small onClick={confirm}>Add</Btn>
        <Btn variant="ghost" small onClick={cancelAdd}>Cancel</Btn>
      </div>
    );
  }

  return (
    <Select
      value={value}
      invalid={invalid}
      onChange={e => { if (e.target.value === '__add__') startAdd(); else onChange(e.target.value); }}
    >
      <option value="">{placeholder}</option>
      {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      <option value="__add__">＋ Add new…</option>
    </Select>
  );
};

// ─── New / Edit Class modal ─────────────────────────────────────────────────────
const ClassFormModal = ({ open, onClose, onSave, store, teachers, editing }) => {
  const blank = { name:'', description:'', group:'', room:'', capacity:'10', day:'Monday', time:'', teacher: teachers[0]?.name || '', status:'active', levelId:'', examBoardId:'' };
  const [form, setForm] = React.useState(blank);
  const [touched, setTouched] = React.useState(false);

  React.useEffect(() => {
    if (open) { setForm(editing ? { ...editing, capacity: String(editing.capacity) } : blank); setTouched(false); }
  }, [open, editing]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const errs = {
    name:    !form.name.trim() ? 'Subject is required' : '',
    group:   !form.group.trim() ? 'Group is required' : '',
    time:    !form.time.trim() ? 'Time is required' : '',
  };
  const valid = !errs.name && !errs.group && !errs.time;
  const color = subjectColor(form.name || 'GCSE Mathematics');

  const submit = () => {
    setTouched(true);
    if (!valid) return;
    onSave({
      ...form,
      capacity: parseInt(form.capacity, 10) || 10,
      students: editing ? editing.students : 0,
    });
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose}
      icon="book" iconColor={color}
      title={editing ? 'Edit Class' : 'Create New Class'}
      subtitle={editing ? 'Update the details for this class.' : 'Set up a new class and assign a teacher.'}
      width={560}
      footer={<>
        <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" icon="check" onClick={submit}>{editing ? 'Save Changes' : 'Create Class'}</Btn>
      </>}
    >
      {/* Live preview chip */}
      <div style={{
        display:'flex', alignItems:'center', gap:12, padding:'12px 14px', marginBottom:18,
        background: color + '12', border:`1px solid ${color}33`, borderRadius:10,
      }}>
        <div style={{ width:38, height:38, borderRadius:9, background:color, color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
          <Icon name="book" size={18} />
        </div>
        <div style={{ minWidth:0 }}>
          <div style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>{form.name || 'New class'}</div>
          <div style={{ fontSize:12, color:DS.muted }}>{[form.group, form.day && form.time ? `${form.day} · ${form.time}` : null].filter(Boolean).join('  ·  ') || 'Year group · schedule'}</div>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
        <Field label="Subject / Name" required error={touched && errs.name} style={{ gridColumn:'1 / -1' }}>
          <Input value={form.name} onChange={e => set('name', e.target.value)} invalid={touched && !!errs.name} placeholder="e.g. GCSE Mathematics" />
        </Field>
        <Field label="Short Description" style={{ gridColumn:'1 / -1' }}>
          <Textarea value={form.description || ''} onChange={e => set('description', e.target.value)} placeholder="Optional — a brief description of this class…" />
        </Field>
        <Field label="Year group" required error={touched && errs.group}>
          <Input value={form.group} onChange={e => set('group', e.target.value)} invalid={touched && !!errs.group} placeholder="e.g. Year 10 – Group A" />
        </Field>
        <Field label="Room">
          <Input value={form.room} onChange={e => set('room', e.target.value)} icon="pin" placeholder="e.g. Room 3" />
        </Field>
        {store && <Field label="Level">
          <DimensionSelect options={store.levels} value={form.levelId || ''} onChange={v => set('levelId', v)} onCreate={store.addLevel} placeholder="Select level…" />
        </Field>}
        {store && <Field label="Exam board">
          <DimensionSelect options={store.examBoards} value={form.examBoardId || ''} onChange={v => set('examBoardId', v)} onCreate={store.addExamBoard} placeholder="Select exam board…" />
        </Field>}
        <Field label="Day">
          <Select value={form.day} onChange={e => set('day', e.target.value)}>
            {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d => <option key={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Time" required error={touched && errs.time}>
          <Input value={form.time} onChange={e => set('time', e.target.value)} invalid={touched && !!errs.time} icon="clock" placeholder="e.g. 09:00–10:30" />
        </Field>
        <Field label="Teacher">
          <Select value={form.teacher} onChange={e => set('teacher', e.target.value)}>
            {teachers.map(t => <option key={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Capacity">
          <Input type="number" min="1" value={form.capacity} onChange={e => set('capacity', e.target.value)} icon="users" placeholder="10" />
        </Field>
      </div>
    </Modal>
  );
};

// ─── Subject form modal (create / edit) ─────────────────────────────────────────
const SUBJECT_PALETTE = ['#4F46E5','#0891B2','#0D9488','#D97706','#DC2626','#7C3AED','#DB2777','#2563EB'];
const SUBJECT_LEVELS = ['GCSE','A-Level','GCSE & A-Level','KS3','Entry Level','IB'];

const SubjectFormModal = ({ open, onClose, onSave, editing }) => {
  const blank = { name:'', level:'GCSE', color:SUBJECT_PALETTE[0], description:'' };
  const [form, setForm] = React.useState(blank);
  const [touched, setTouched] = React.useState(false);

  React.useEffect(() => { if (open) { setForm(editing ? { ...editing } : blank); setTouched(false); } }, [open, editing]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const err = !form.name.trim() ? 'Subject name is required' : '';

  const submit = () => {
    setTouched(true);
    if (err) return;
    onSave({ ...form, name: form.name.trim(), description: form.description.trim() });
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose}
      icon="book" iconColor={form.color}
      title={editing ? 'Edit Subject' : 'Add Subject'}
      subtitle={editing ? 'Update this subject offering.' : 'Create a new subject for classes, teachers and students to sit under.'}
      width={520}
      footer={<>
        <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" icon="check" onClick={submit}>{editing ? 'Save Changes' : 'Add Subject'}</Btn>
      </>}
    >
      {/* Live preview chip */}
      <div style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', marginBottom:18, background:form.color+'12', border:`1px solid ${form.color}33`, borderRadius:10 }}>
        <div style={{ width:38, height:38, borderRadius:9, background:form.color, color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
          <Icon name="book" size={18} />
        </div>
        <div style={{ minWidth:0 }}>
          <div style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>{form.name || 'New subject'}</div>
          <div style={{ fontSize:12, color:DS.muted }}>{form.level}</div>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
        <Field label="Subject name" required error={touched && err} style={{ gridColumn:'1 / -1' }}>
          <Input value={form.name} onChange={e => set('name', e.target.value)} invalid={touched && !!err} placeholder="e.g. Mathematics" />
        </Field>
        <Field label="Level" style={{ gridColumn:'1 / -1' }}>
          <Select value={form.level} onChange={e => set('level', e.target.value)}>
            {SUBJECT_LEVELS.map(l => <option key={l}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Colour" style={{ gridColumn:'1 / -1' }}>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {SUBJECT_PALETTE.map(c => (
              <button key={c} onClick={() => set('color', c)} title={c} style={{
                width:28, height:28, borderRadius:8, cursor:'pointer', background:c, padding:0,
                border:`2px solid ${form.color === c ? DS.text : 'transparent'}`,
                outline: form.color === c ? `2px solid ${c}55` : 'none', outlineOffset:1,
              }} />
            ))}
          </div>
        </Field>
        <Field label="Description" style={{ gridColumn:'1 / -1' }}>
          <Textarea value={form.description} onChange={e => set('description', e.target.value)} placeholder="Optional — what this subject covers…" />
        </Field>
      </div>
    </Modal>
  );
};

// Roll up classes / teachers / students that sit under a subject (by name match).
const subjectRollup = (store, sub) => ({
  classes:  store.classes.filter(c => matchesSubject(sub, [c.name])),
  teachers: store.teachers.filter(t => matchesSubject(sub, t.subjects || [t.subject])),
  students: store.students.filter(s => matchesSubject(sub, s.subjects || [])),
});

// ─── Subjects ────────────────────────────────────────────────────────────────────
// A subject is a container, not a record: what an admin wants from this page is
// "what do we teach, who teaches it, and is any of it unstaffed or empty" — which
// a row of thin numeric columns answers badly. So it's a card grid keyed on the
// subject's own colour, with the three rollups that matter on each card and the
// problem states (no classes, no teacher) called out on the card itself.

// One subject tile. The whole card opens the subject; the kebab carries only the
// actions the card itself doesn't perform.
const SubjectCard = ({ sub, rollup, onOpen, onEdit, onRemove }) => {
  const [hov, setHov] = React.useState(false);
  const color = sub.color || subjectColor(sub.name);
  const empty = rollup.classes.length === 0;
  const unstaffed = !empty && rollup.teachers.length === 0;
  return (
    <div
      onClick={onOpen}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        position: 'relative', cursor: 'pointer', borderRadius: 12, overflow: 'hidden',
        background: DS.card, boxShadow: hov ? DS.cardShadowHover || DS.cardShadow : DS.cardShadow,
        border: `1px solid ${hov ? color + '66' : DS.cardBorder}`,
        transform: hov ? 'translateY(-1px)' : 'none',
        transition: 'border-color 0.14s ease, transform 0.14s ease',
      }}
    >
      {/* Colour band — the subject's identity, carried through to classes and the timetable */}
      <div style={{ height: 4, background: `linear-gradient(90deg, ${color}, ${shadeColor(color, -22)})` }} />

      <div style={{ padding: '16px 18px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10, flexShrink: 0,
            background: color + '18', color,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Icon name="book" size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: DS.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.name}</div>
            <div style={{ fontSize: 12, color: DS.muted, marginTop: 2 }}>{sub.level || 'All levels'}</div>
          </div>
          <span onClick={e => e.stopPropagation()}>
            <RowActionsMenu items={[
              { label: 'Edit', icon: 'edit', onClick: onEdit },
              { label: 'Remove', icon: 'trash', danger: true, onClick: onRemove },
            ]} />
          </span>
        </div>

        {sub.description && (
          <div style={{
            fontSize: 12.5, color: DS.muted, lineHeight: 1.5, marginTop: 12,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>{sub.description}</div>
        )}

        {/* The three rollups, as one hairline-divided strip rather than three columns
            of icons and numbers scattered across a table row. */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', marginTop: 16,
          borderTop: `1px solid ${DS.border}`, paddingTop: 14,
        }}>
          {[['Classes', rollup.classes.length], ['Teachers', rollup.teachers.length], ['Students', rollup.students.length]]
            .map(([label, value], i) => (
              <div key={label} style={{ borderLeft: i === 0 ? 'none' : `1px solid ${DS.border}`, paddingLeft: i === 0 ? 0 : 14 }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: DS.text, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
                <div style={{ fontSize: 11, color: DS.faint, marginTop: 5, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>{label}</div>
              </div>
            ))}
        </div>

        {(empty || unstaffed) && (
          <div style={{ marginTop: 14 }}>
            <StatusPill tone="warning" dot>{empty ? 'No classes yet' : 'No teacher assigned'}</StatusPill>
          </div>
        )}
      </div>
    </div>
  );
};

const SubjectsPage = ({ store }) => {
  const [search, setSearch] = React.useState('');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(null);

  const q = search.trim().toLowerCase();
  const all = store.subjects;
  const subjects = all.filter(s =>
    !q || s.name.toLowerCase().includes(q) || (s.level || '').toLowerCase().includes(q));

  const rollups = {};
  all.forEach(s => { rollups[s.id] = subjectRollup(store, s); });
  const taughtBy = new Set();
  all.forEach(s => rollups[s.id].teachers.forEach(t => taughtBy.add(t)));
  const emptyCount = all.filter(s => rollups[s.id].classes.length === 0).length;
  const classCount = all.reduce((a, s) => a + rollups[s.id].classes.length, 0);

  const handleSave = data => { editing ? store.updateSubject(editing.id, data) : store.addSubject(data); };
  const openAdd = () => { setEditing(null); setModalOpen(true); };
  const openEdit = s => { setEditing(s); setModalOpen(true); };
  const remove = s => { if (window.confirm(`Remove “${s.name}”? Classes and students keep their data — only the subject entry is deleted.`)) store.removeSubject(s.id); };

  return (
    <div style={pageFrame()}>
      <PageHeader
        title="Subjects"
        subtitle={`${all.length} subjects · ${classCount} classes · taught by ${taughtBy.size} teachers`}
        actions={[<Btn key="add" variant="primary" icon="plus" small onClick={openAdd}>Add Subject</Btn>]}
      />

      <StatBand variant="plain" stats={[
        { label: 'Subjects', value: all.length, sub: 'offered by this centre' },
        { label: 'Classes', value: classCount, sub: 'across every subject' },
        { label: 'Teaching staff', value: taughtBy.size, sub: 'teach at least one' },
        { label: 'Without classes', value: emptyCount, sub: emptyCount ? 'nothing scheduled yet' : 'all are taught',
          tone: emptyCount ? DS.warning : DS.success,
          hint: 'Subjects on the list that no class currently uses' },
      ]} />

      <div style={{ display:'flex', gap:12, marginBottom:20, alignItems:'center' }}>
        <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search subjects…" />
      </div>

      {subjects.length === 0 ? (
        <Card>
          <EmptyState icon="book" title="No subjects found"
            message={q ? `No subjects match “${search}”.` : 'Add your first subject to group classes and students.'}
            action={!q && <Btn variant="primary" icon="plus" onClick={openAdd}>Add Subject</Btn>} />
        </Card>
      ) : (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(268px, 1fr))', gap:16 }}>
          {subjects.map(sub => (
            <SubjectCard key={sub.id} sub={sub} rollup={rollups[sub.id]}
              onOpen={() => adminNav('subject_detail', sub.id)}
              onEdit={() => openEdit(sub)}
              onRemove={() => remove(sub)} />
          ))}
        </div>
      )}

      <SubjectFormModal open={modalOpen} onClose={() => setModalOpen(false)} onSave={handleSave} editing={editing} />
    </div>
  );
};

// ─── Subject detail page (all classes / teachers / students under a subject) ─────
const SubjectDetailPage = () => {
  const store = useAdminStore();
  const id = adminParam();
  const sub = store.subjects.find(s => s.id === id);
  const [modalOpen, setModalOpen] = React.useState(false);
  usePageTrail([{ label: sub ? sub.name : 'Subject' }]);

  if (!sub) return (
    <div style={pageFrame()}>
      <EmptyState icon="book" title="Subject not found" message="This subject may have been removed." action={<Btn variant="primary" onClick={() => adminNav('subjects')}>Back to Subjects</Btn>} />
    </div>
  );

  const color = sub.color || subjectColor(sub.name);
  const { classes, teachers, students } = subjectRollup(store, sub);
  const totalSeats = classes.reduce((a, c) => a + c.capacity, 0);
  const filledSeats = classes.reduce((a, c) => a + c.students, 0);

  const stat = (label, value, first) => (
    <div style={{ padding:'16px 24px', borderLeft: first ? 'none' : `1px solid ${DS.border}` }}>
      <div style={{ fontSize:12, color:DS.muted }}>{label}</div>
      <div style={{ fontSize:22, fontWeight:700, color:DS.text, marginTop:2 }}>{value}</div>
    </div>
  );

  const handleSave = data => store.updateSubject(sub.id, data);

  return (
    <div style={pageFrame()}>
      <FlowHeader title={sub.name} subtitle={sub.level} onBack={() => adminNav('subjects')} backLabel="Subjects" />

      {/* Hero */}
      <Card style={{ marginBottom:20 }}>
        <div style={{ padding:'22px 24px', display:'flex', alignItems:'center', gap:18 }}>
          <div style={{ width:64, height:64, borderRadius:14, background:color+'18', color, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="book" size={28} /></div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:20, fontWeight:700, color:DS.text }}>{sub.name}</div>
            <div style={{ marginTop:6, display:'flex', gap:6, flexWrap:'wrap' }}><Badge variant="accent">{sub.level}</Badge></div>
            {sub.description && <p style={{ fontSize:13, color:DS.muted, lineHeight:1.6, margin:'10px 0 0', maxWidth:560 }}>{sub.description}</p>}
          </div>
          <div style={{ display:'flex', gap:8 }}>
            <Btn variant="primary" icon="edit" onClick={() => setModalOpen(true)}>Edit Subject</Btn>
          </div>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', borderTop:`1px solid ${DS.border}` }}>
          {stat('Classes', classes.length, true)}
          {stat('Teachers', teachers.length)}
          {stat('Students', students.length)}
          {stat('Seats Filled', totalSeats ? `${filledSeats}/${totalSeats}` : '—')}
        </div>
      </Card>

      {/* Classes */}
      <Card title={`Classes · ${classes.length}`} style={{ marginBottom:20 }} actions={<Btn variant="secondary" icon="plus" small onClick={() => adminNav('classes_add')}>Add Class</Btn>}>
        {classes.length === 0 ? (
          <EmptyState icon="book" title="No classes" message={`No classes are running under ${sub.name} yet.`} />
        ) : (
          <Table
            cols={['Class','Teacher','Students','Schedule','Room','']}
            rows={classes.map(c => {
              const cc = subjectColor(c.name);
              const teacher = store.teachers.find(t => t.name === c.teacher);
              return [
                <button onClick={() => adminNav('class_detail', c.id)} style={{ display:'flex', alignItems:'center', gap:10, background:'none', border:'none', padding:0, cursor:'pointer', textAlign:'left' }}>
                  <span style={{ width:9, height:9, borderRadius:'50%', background:cc, flexShrink:0 }} />
                  <div><div style={{ fontSize:13.5, fontWeight:600, color:DS.accent }}>{c.name}</div><div style={{ fontSize:11.5, color:DS.faint }}>{c.group}</div></div>
                </button>,
                <span style={{ fontSize:13, color:DS.sub }}>{c.teacher}</span>,
                <span style={{ fontSize:12.5, color:DS.sub }}>{c.students}/{c.capacity}</span>,
                <span style={{ fontSize:12.5, color:DS.muted, display:'inline-flex', alignItems:'center', gap:5 }}><Icon name="clock" size={13} color={DS.faint} />{c.day} {c.time}</span>,
                <span style={{ fontSize:12.5, color:DS.muted, display:'inline-flex', alignItems:'center', gap:5 }}><Icon name="pin" size={13} color={DS.faint} />{c.room || '—'}</span>,
                <Btn variant="ghost" icon="eye" small onClick={() => adminNav('class_detail', c.id)}>View</Btn>,
              ];
            })}
          />
        )}
      </Card>

      {/* Teachers */}
      <Card title={`Teachers · ${teachers.length}`} style={{ marginBottom:20 }}>
        {teachers.length === 0 ? (
          <EmptyState icon="users" title="No teachers" message={`No teachers are assigned to ${sub.name}.`} />
        ) : (
          <Table
            cols={['Teacher','Subjects','Classes','Email','']}
            rows={teachers.map(t => [
              <button onClick={() => adminNav('teacher_profile', t.id)} style={{ background:'none', border:'none', padding:0, cursor:'pointer', textAlign:'left' }}>
                <span style={{ fontSize:13, fontWeight:600, color:DS.accent }}>{t.name}</span>
              </button>,
              <span style={{ fontSize:12.5, color:DS.muted }}>{t.subject || (t.subjects || []).join(' / ') || '—'}</span>,
              <span style={{ fontSize:13, color:DS.sub }}>{store.classes.filter(c => c.teacher === t.name).length}</span>,
              <span style={{ fontSize:12.5, color:DS.muted }}>{t.email || '—'}</span>,
              <Btn variant="ghost" icon="eye" small onClick={() => adminNav('teacher_profile', t.id)}>Profile</Btn>,
            ])}
          />
        )}
      </Card>

      {/* Students */}
      <Card title={`Students · ${students.length}`} style={{ marginBottom:20 }}>
        {students.length === 0 ? (
          <EmptyState icon="graduation" title="No students" message={`No students are enrolled in ${sub.name}.`} />
        ) : (
          <Table
            cols={['Student','Year','Attendance','HW %','Attainment','']}
            rows={students.map(s => [
              <button onClick={() => adminNav('student_profile', s.id)} style={{ background:'none', border:'none', padding:0, cursor:'pointer', textAlign:'left' }}>
                <span style={{ fontSize:13, fontWeight:600, color:DS.accent }}>{studentName(s)}</span>
              </button>,
              <span style={{ fontSize:13, color:DS.muted }}>{s.year}</span>,
              <span style={{ fontSize:13, fontWeight:600, color: s.attendance < 80 ? DS.danger : DS.success }}>{s.attendance}%</span>,
              <span style={{ fontSize:13, fontWeight:600, color: s.hw < 50 ? DS.danger : DS.success }}>{s.hw}%</span>,
              <ScorePill score={window.studentAttainment(s)} />,
              <Btn variant="ghost" icon="eye" small onClick={() => adminNav('student_profile', s.id)}>Profile</Btn>,
            ])}
          />
        )}
      </Card>

      <SubjectFormModal open={modalOpen} onClose={() => setModalOpen(false)} onSave={handleSave} editing={sub} />
    </div>
  );
};

// ─── Admin Classes Page ─────────────────────────────────────────────────────────
const AdminClassesPage = ({ section }) => {
  const store = useAdminStore();
  // The Classes/Subjects split is driven by which nav item you came in on —
  // `classes` vs `subjects` (the router pins section="subjects" for the latter),
  // not an in-page toggle. Default to Classes when no section is supplied.
  const view = section === 'subjects' ? 'subjects' : 'classes';
  const [search, setSearch] = React.useState('');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  // Classes | Requests — teacher class-change requests are worked from here
  // (decision #46). A dashboard alert or the nav badge can land straight on them.
  const [pane, setPane] = React.useState(() => {
    if (window.__classesPane) { const p = window.__classesPane; window.__classesPane = null; return p; }
    return 'classes';
  });
  const requests = window.useClassRequests ? window.useClassRequests() : [];
  const openRequests = requests.filter(r => r.status === 'open').length;

  const classes = store.classes;
  const totalSeats = classes.reduce((s, c) => s + c.capacity, 0);
  const filledSeats = classes.reduce((s, c) => s + c.students, 0);
  const avgFill = totalSeats ? Math.round((filledSeats / totalSeats) * 100) : 0;
  const unstaffed = classes.filter(c => !c.teacher).length;
  const full = classes.filter(c => c.capacity && c.students >= c.capacity).length;

  const filtered = classes.filter(c => {
    const q = search.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.teacher.toLowerCase().includes(q) || c.group.toLowerCase().includes(q);
  });

  const handleSave = data => { if (editing) store.updateClass(editing.id, data); };

  // Subjects is its own page now, not a second mode of this one.
  if (view === 'subjects') return <SubjectsPage store={store} />;

  return (
    <div style={pageFrame()}>
      <PageHeader
        title="Classes"
        subtitle={`${classes.length} classes · ${filledSeats} enrolments · ${avgFill}% average capacity`}
        actions={[<Btn key="new" variant="primary" icon="plus" small onClick={() => adminNav('classes_add')}>Add Class</Btn>]}
      />

      <StatBand style={{ marginBottom: 22 }} stats={[
        { label: 'Classes', value: classes.length, sub: `across ${store.subjects.length} subjects` },
        { label: 'Enrolments', value: filledSeats, sub: `${Math.max(0, totalSeats - filledSeats)} seats free` },
        { label: 'Capacity used', value: `${avgFill}%`, sub: `${filledSeats}/${totalSeats} seats`,
          tone: avgFill >= 95 ? DS.warning : undefined },
        { label: 'Full classes', value: full, sub: full ? 'at or over capacity' : 'all have room',
          tone: full ? DS.warning : undefined },
        { label: 'Unstaffed', value: unstaffed, sub: unstaffed ? 'no teacher assigned' : 'all assigned',
          tone: unstaffed ? DS.danger : DS.success },
      ]} />

      {/* Toolbar — Classes | Requests, then search (Classes/Subjects split lives in the sidebar nav) */}
      <div style={{ display:'flex', gap:12, marginBottom:20, alignItems:'center' }}>
        <Segmented value={pane} onChange={setPane} options={[
          { id:'classes', label:'Classes' },
          { id:'requests', label:'Requests', count: openRequests || null },
        ]} />
        {pane === 'classes' && <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search classes, subjects or teachers…" />}
      </div>

      {pane === 'requests' && window.ClassRequestsQueue && <window.ClassRequestsQueue />}

      {pane === 'classes' && <Card>
        {filtered.length === 0 ? (
          <EmptyState icon="book" title="No classes found" message={search ? `No classes match “${search}”.` : 'Create your first class to start scheduling sessions.'} action={!search && <Btn variant="primary" icon="plus" onClick={() => adminNav('classes_add')}>Add Class</Btn>} />
        ) : (
          <Table
            cols={['Class','Teacher','Schedule','Room','Enrolment',{ label:'', align:'right', width:44 }]}
            rows={filtered.map(cls => {
              const color = subjectColor(cls.name);
              const fill = cls.capacity ? Math.min(100, Math.round((cls.students / cls.capacity) * 100)) : 0;
              const fillColor = fill >= 100 ? DS.danger : fill >= 85 ? DS.warning : DS.success;
              const onCover = coverActive(cls);
              return {
                onClick: () => adminNav('class_detail', cls.id),
                cells: [
                  // Colour spine + group line — the same class identity the teacher's
                  // own list uses, so an admin and a teacher looking at one class are
                  // looking at the same object.
                  <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                    <span style={{ width:4, alignSelf:'stretch', minHeight:34, borderRadius:2, background:color, flexShrink:0 }} />
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontSize:13.5, fontWeight:600, color:DS.text }}>{cls.name}</div>
                      <div style={{ fontSize:11.5, color:DS.faint }}>{cls.group}</div>
                    </div>
                  </div>,
                  // Cover is operational truth: who is actually taking this class now,
                  // not just whose name sits on the timetable.
                  cls.teacher ? (
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontSize:13, color:DS.sub, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                        {onCover ? onCover.teacher : cls.teacher}
                      </div>
                      {onCover && <div style={{ fontSize:11, color:DS.warning, marginTop:2 }}>covering {cls.teacher}</div>}
                    </div>
                  ) : <StatusPill tone="danger">Unstaffed</StatusPill>,
                  <span style={{ fontSize:12.5, color:DS.muted, display:'inline-flex', alignItems:'center', gap:5, whiteSpace:'nowrap' }}><Icon name="clock" size={13} color={DS.faint} />{cls.day} {cls.time}</span>,
                  <span style={{ fontSize:12.5, color:DS.muted, display:'inline-flex', alignItems:'center', gap:5 }}><Icon name="pin" size={13} color={DS.faint} />{cls.room || '—'}</span>,
                  <div style={{ display:'flex', alignItems:'center', gap:9 }}>
                    <div style={{ width:56, height:6, background:DS.surface, borderRadius:3, overflow:'hidden' }}>
                      <div style={{ width:`${fill}%`, height:'100%', background:fillColor }} />
                    </div>
                    <span style={{ fontSize:12.5, fontWeight:600, color:DS.sub, fontVariantNumeric:'tabular-nums', whiteSpace:'nowrap' }}>{cls.students}/{cls.capacity}</span>
                  </div>,
                  // The row opens the class, so the kebab only carries what the row
                  // does NOT do — edit in place, post to this class, jump to the grid.
                  <span onClick={e => e.stopPropagation()}>
                    <RowActionsMenu items={[
                      { label:'Edit details', icon:'edit', onClick:() => { setEditing(cls); setModalOpen(true); } },
                      { label:'Post announcement', icon:'megaphone', onClick:() => announceToClass(cls) },
                      { label:'Open schedule', icon:'calendar', onClick:() => window.__navigate && window.__navigate('admin', 'schedule') },
                    ]} />
                  </span>,
                ],
              };
            })}
          />
        )}
      </Card>}

      <ClassFormModal open={modalOpen} onClose={() => setModalOpen(false)} onSave={handleSave} store={store} teachers={store.teachers} editing={editing} />
    </div>
  );
};

// ─── Add Class — full-page flow ──────────────────────────────────────────────────
// Three steps: Details (name/description + the four configurable dimensions),
// Schedule (timetable slot + room/capacity), and Students (assign teacher + roster).
// The four dimensions (subject / year group / level / exam board) are NOT fixed
// dropdowns — each uses <DimensionSelect>, so the admin can pick an existing value
// or type a brand-new one that's persisted to the store and reusable next time.
const CLASS_STEPS = ['Details', 'Schedule', 'Students'];

const AddClassPage = () => {
  const store = useAdminStore();
  const [step, setStep] = React.useState(0);
  const [touched, setTouched] = React.useState(false);
  const [search, setSearch] = React.useState('');
  // Opened from a teacher's new-class request (ClassRequests.jsx): the request is
  // a PREFILL, never a creation — subject / year / level / teacher / preferred slot
  // arrive filled in and the admin still decides the day, time and room.
  const [prefill] = React.useState(() => { const p = window.__classPrefill || null; window.__classPrefill = null; return p; });
  const byName = (list, name) => (list || []).find(x => String(x.name).toLowerCase() === String(name || '').toLowerCase());
  const addMinutes = (hhmm, mins) => { const [h, m] = String(hhmm).split(':').map(Number); const t = (h * 60 + m + mins) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  const [form, setForm] = React.useState(() => ({
    name: prefill ? [prefill.level, prefill.subject].filter(Boolean).join(' ') : '', description:'',
    subjectId: (prefill && byName(store.subjects, prefill.subject) || {}).id || '',
    yearGroupId: (prefill && byName(store.yearGroups, prefill.yearGroup) || {}).id || '',
    levelId: (prefill && byName(store.levels, prefill.level) || {}).id || '',
    examBoardId:'',
    groupLabel:'',
    // Default the teacher to the signed-in teaching principal so a class the admin
    // creates immediately shows up on the (single-persona) teacher surface — the
    // teacher view resolves "my classes" by matching this name. Admin can change it.
    teacher: (prefill && prefill.teacher) || (window.teacherMetrics && window.teacherMetrics.getPrincipal && window.teacherMetrics.getPrincipal().name) || '',
    room:'', day: (prefill && prefill.day) || 'Monday',
    startTime: (prefill && prefill.startTime) || '09:00',
    endTime: (prefill && prefill.startTime) ? addMinutes(prefill.startTime, 90) : '10:30',
    capacity: prefill && prefill.capacity ? String(Math.max(prefill.capacity, 6)) : '10', status:'active', studentIds:[],
  }));
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggleStudent = id => setForm(f => ({ ...f, studentIds: f.studentIds.includes(id) ? f.studentIds.filter(x => x !== id) : [...f.studentIds, id] }));

  const subjectName = store.subjects.find(s => s.id === form.subjectId)?.name || '';
  const yearName    = store.yearGroups.find(y => y.id === form.yearGroupId)?.name || '';
  const levelName   = store.levels.find(l => l.id === form.levelId)?.name || '';
  const color = subjectColor(subjectName || form.name || 'GCSE Mathematics');
  // Composite display values used on save: keep the existing flat shape that the
  // list, detail page and timetable all read (name / group / time) so nothing breaks.
  const displayName = [levelName, subjectName].filter(Boolean).join(' ') || form.name.trim();
  const groupValue  = [yearName, form.groupLabel.trim()].filter(Boolean).join(' – ');
  const timeValue   = form.startTime && form.endTime ? `${form.startTime}–${form.endTime}` : (form.startTime || '');

  const stepErrs = [
    { name: !form.name.trim() ? 'Class name is required' : '', subject: !form.subjectId ? 'Select or add a subject' : '', year: !form.yearGroupId ? 'Select or add a year group' : '' },
    { time: !form.startTime || !form.endTime ? 'Start and end time are required' : '' },
    {},
  ];
  const stepValid = i => !Object.values(stepErrs[i]).some(Boolean);
  const next = () => { setTouched(true); if (!stepValid(step)) return; setTouched(false); setStep(s => Math.min(s + 1, CLASS_STEPS.length - 1)); };
  const back = () => step === 0 ? adminNav('classes') : setStep(s => s - 1);
  usePageTrail([
    { label: 'Create a class', onClick: step === 0 ? null : () => setStep(0) },
    { label: CLASS_STEPS[step] },
  ]);

  const submit = () => {
    setTouched(true);
    if (!stepValid(0)) { setStep(0); return; }
    if (!stepValid(1)) { setStep(1); return; }
    const teacher = form.teacher || (window.teacherMetrics && window.teacherMetrics.getPrincipal && window.teacherMetrics.getPrincipal().name) || store.teachers[0]?.name || '—';
    // Persist the rich record: the four dimension ids + the flat fields the rest of
    // the app already reads (name/group/teacher/day/time/room), plus the roster.
    // createClassWithRoster also writes each student's classIds in the same persist.
    const newId = store.createClassWithRoster({
      name: form.name.trim(),
      description: form.description.trim(),
      subjectId: form.subjectId, yearGroupId: form.yearGroupId, levelId: form.levelId, examBoardId: form.examBoardId,
      group: groupValue || yearName,
      teacherId: store.teachers.find(t => t.name === teacher)?.id || '',
      teacher,
      room: form.room.trim(), day: form.day, time: timeValue,
      schedule: { day: form.day, startTime: form.startTime, endTime: form.endTime },
      capacity: parseInt(form.capacity, 10) || 10,
      studentIds: form.studentIds, students: form.studentIds.length,
      status: form.status, tags: levelName ? [levelName] : [],
    }, form.studentIds);
    if (window.markCentreSetup) window.markCentreSetup('classes');   // setup step: a class now exists at this centre
    // Close the teacher's request that this class answers, linking the new class.
    if (prefill && prefill.requestId && window.allAcesClassRequests) {
      window.allAcesClassRequests.decide(prefill.requestId, 'actioned',
        `Class created: ${form.name.trim()} · ${form.day} ${timeValue}${form.room.trim() ? ` · ${form.room.trim()}` : ''}.`, { resultClassId: newId });
      window.__classesPane = 'requests';
    }
    adminNav('classes');
  };

  const q = search.trim().toLowerCase();
  const studentMatches = store.students.filter(s => !q || studentName(s).toLowerCase().includes(q) || (s.year || '').toLowerCase().includes(q));

  // Advisory only (decision #55): the admin owns the timetable and may override —
  // this names the conflict, it never blocks Create.
  const slot = { day: form.day, start: form.startTime, end: form.endTime };
  const selTeacher = store.teachers.find(t => t.name === form.teacher);
  const slotWarnings = [availabilityIssue(store, selTeacher, slot), teachingClash(store, selTeacher, slot)].filter(Boolean);
  const slotWarning = slotWarnings.length > 0 && (
    <div style={{ display:'flex', gap:9, alignItems:'flex-start', padding:'10px 12px', margin:'4px 0 14px', background:DS.warningBg, border:`1px solid ${DS.warningBorder}`, borderRadius:9, fontSize:12.5, color:DS.sub, lineHeight:1.5 }}>
      <Icon name="alert" size={15} color={DS.warning} />
      <div>{slotWarnings.map(w => <div key={w}>{w}.</div>)}<div style={{ color:DS.muted }}>You can still create the class — this is a heads-up, not a block.</div></div>
    </div>
  );

  return (
    <div style={pageFrame({ narrow: true })}>
      <FlowHeader title="Create New Class" subtitle="Set up a new class group"
        onBack={back} backLabel={step === 0 ? 'Classes' : CLASS_STEPS[step - 1]} />
      <StepTabs steps={CLASS_STEPS} current={step} onJump={setStep} />

      {prefill && (
        <div style={{ display:'flex', gap:10, alignItems:'flex-start', padding:'12px 14px', marginBottom:14, background:DS.infoBg, border:`1px solid ${DS.cardBorder}`, borderRadius:10, fontSize:12.5, color:DS.sub, lineHeight:1.5 }}>
          <Icon name="send" size={15} color={DS.info} />
          <div>
            <strong style={{ color:DS.text }}>Prefilled from {prefill.teacher}’s request.</strong> Their preferred slot is filled in, but the day, time and room are still your call. Creating the class closes the request and tells them.
            {prefill.note && <div style={{ marginTop:4, color:DS.muted }}>“{prefill.note}”</div>}
          </div>
        </div>
      )}

      {/* Live preview chip */}
      <div style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', marginBottom:18, background: color + '12', border:`1px solid ${color}33`, borderRadius:10 }}>
        <div style={{ width:38, height:38, borderRadius:9, background:color, color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="book" size={18} /></div>
        <div style={{ minWidth:0 }}>
          <div style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>{form.name.trim() || displayName || 'New class'}</div>
          <div style={{ fontSize:12, color:DS.muted }}>{[groupValue || yearName, timeValue ? `${form.day} · ${timeValue}` : null].filter(Boolean).join('  ·  ') || 'Year group · schedule'}</div>
        </div>
      </div>

      <Card>
        <div style={{ padding:'24px 26px' }}>
          {step === 0 && (<>
            <FlowSection icon="book" title="Class Details" />
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 18px' }}>
              <Field label="Class Name" required error={touched && stepErrs[0].name} style={{ gridColumn:'1 / -1' }} hint="Name it however you like — e.g. “Class 21J” or “Year 11 Maths”.">
                <Input value={form.name} onChange={e => set('name', e.target.value)} invalid={touched && !!stepErrs[0].name} placeholder="e.g. Class 21J" />
              </Field>
              <Field label="Short Description" style={{ gridColumn:'1 / -1' }}>
                <Textarea value={form.description} onChange={e => set('description', e.target.value)} placeholder="Optional — a brief description of this class…" />
              </Field>
              <Field label="Subject" required error={touched && stepErrs[0].subject}>
                <DimensionSelect options={store.subjects} value={form.subjectId} onChange={v => set('subjectId', v)} onCreate={store.addSubjectInline} placeholder="Select subject…" invalid={touched && !!stepErrs[0].subject} />
              </Field>
              <Field label="Year Group" required error={touched && stepErrs[0].year}>
                <DimensionSelect options={store.yearGroups} value={form.yearGroupId} onChange={v => set('yearGroupId', v)} onCreate={store.addYearGroup} placeholder="Select year…" invalid={touched && !!stepErrs[0].year} />
              </Field>
              <Field label="Level">
                <DimensionSelect options={store.levels} value={form.levelId} onChange={v => set('levelId', v)} onCreate={store.addLevel} placeholder="Select level…" />
              </Field>
              <Field label="Exam Board">
                <DimensionSelect options={store.examBoards} value={form.examBoardId} onChange={v => set('examBoardId', v)} onCreate={store.addExamBoard} placeholder="Select exam board…" />
              </Field>
              <Field label="Group Label" hint="Optional — e.g. “Group A” to split a year into sets." style={{ gridColumn:'1 / -1' }}>
                <Input value={form.groupLabel} onChange={e => set('groupLabel', e.target.value)} placeholder="e.g. Group A" />
              </Field>
            </div>
          </>)}

          {step === 1 && (<>
            <FlowSection icon="calendar" title="Timetable Slot" />
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'0 18px' }}>
              <Field label="Day"><Select value={form.day} onChange={e => set('day', e.target.value)}>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d => <option key={d}>{d}</option>)}</Select></Field>
              <Field label="Start Time" required error={touched && stepErrs[1].time}><Input type="time" value={form.startTime} onChange={e => set('startTime', e.target.value)} invalid={touched && !!stepErrs[1].time} icon="clock" /></Field>
              <Field label="End Time" required error={touched && stepErrs[1].time}><Input type="time" value={form.endTime} onChange={e => set('endTime', e.target.value)} invalid={touched && !!stepErrs[1].time} icon="clock" /></Field>
            </div>
            {slotWarning}
            <FlowSection icon="pin" title="Room & Capacity" />
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'0 18px' }}>
              <Field label="Room"><Input value={form.room} onChange={e => set('room', e.target.value)} icon="pin" placeholder="e.g. Room 3" /></Field>
              <Field label="Capacity"><Input type="number" min="1" value={form.capacity} onChange={e => set('capacity', e.target.value)} icon="users" placeholder="10" /></Field>
              <Field label="Status"><Select value={form.status} onChange={e => set('status', e.target.value)}><option value="active">Active</option><option value="paused">Paused</option></Select></Field>
            </div>
          </>)}

          {step === 2 && (<>
            <FlowSection icon="user" title="Assign Teacher" />
            <Field label="Teacher">
              <Select value={form.teacher} onChange={e => set('teacher', e.target.value)}>
                <option value="">Assign teacher…</option>
                {store.teachers.map(t => {
                  const off = availabilityIssue(store, t, slot) || teachingClash(store, t, slot);
                  return <option key={t.id} value={t.name}>{t.name}{off ? ' — not free then' : ''}</option>;
                })}
              </Select>
            </Field>
            {slotWarning}

            <FlowSection icon="users" title={`Enrol Students · ${form.studentIds.length} selected`} />
            <div style={{ marginBottom:12 }}>
              <SearchInput value={search} onChange={setSearch} placeholder="Search students by name or year…" />
            </div>
            {studentMatches.length === 0 ? (
              <EmptyState icon="graduation" title="No students found" message={search ? `No students match “${search}”.` : 'No students in the system yet.'} />
            ) : (
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:10, maxHeight:340, overflowY:'auto' }}>
                {studentMatches.map(s => {
                  const on = form.studentIds.includes(s.id);
                  return (
                    <button key={s.id} onClick={() => toggleStudent(s.id)} style={{
                      display:'flex', alignItems:'center', gap:11, textAlign:'left', cursor:'pointer',
                      padding:'10px 12px', borderRadius:10,
                      border:`1px solid ${on ? color : DS.border}`, background: on ? color + '0F' : DS.bg,
                    }}>
                      <div style={{
                        width:20, height:20, borderRadius:6, flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center',
                        border:`1.5px solid ${on ? color : DS.borderDark}`, background: on ? color : 'transparent',
                      }}>{on && <Icon name="check" size={13} color="#fff" strokeWidth={3} />}</div>
                      <Avatar name={studentName(s)} size={28} />
                      <div style={{ minWidth:0, flex:1 }}>
                        <div style={{ fontSize:13, fontWeight:600, color:DS.text, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{studentName(s)}</div>
                        <div style={{ fontSize:11.5, color:DS.muted }}>{s.year}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>)}
        </div>

        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 26px', borderTop:`1px solid ${DS.border}`, background:DS.surface }}>
          <Btn variant="ghost" onClick={back}>{step === 0 ? 'Cancel' : 'Back'}</Btn>
          {step < CLASS_STEPS.length - 1
            ? <Btn variant="primary" icon="chevron_r" onClick={next}>Continue</Btn>
            : <Btn variant="primary" icon="check" onClick={submit}>Create Class</Btn>}
        </div>
      </Card>
    </div>
  );
};

// ─── Class detail page ───────────────────────────────────────────────────────────
// Deterministic pseudo-random in [0,1) from a string seed — keeps demo figures
// (homework scores, weekly attendance, etc.) stable across re-renders for a class.
const seededRand = seed => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

// Assign / edit the cover teacher for a SINGLE class (the Class-detail entry point);
// onApply wires to store.setCover. The multi-class, per-class flow that lets each of
// an away teacher's classes get a different stand-in is TeacherCoverModal, below.
// `editing` = a cover already exists (controls title + the Remove button); `prefill`
// only seeds the form — it may come from an existing cover OR the away teacher's
// booked holiday, so it is kept distinct from whether we're editing.
// Cover candidates ranked by who is actually FREE for these classes over the cover
// window (decision #55): availability + blackout dates + not already teaching then.
// Free first; everyone else still listed, with the reason they may not be.
const rankCoverCandidates = (store, candidates, classes, win) => candidates.map(t => {
  const issues = (classes || []).map(c => {
    const sl = avSplit(c.time);
    const slot = { day: c.day, start: sl.start, end: sl.end, from: win && win.from, to: win && win.to };
    return availabilityIssue(store, t, slot) || teachingClash(store, t, slot, c.id);
  }).filter(Boolean);
  return { t, issue: issues[0] || null, free: (classes || []).length - issues.length };
}).sort((a, b) => (a.issue ? 1 : 0) - (b.issue ? 1 : 0) || b.free - a.free || a.t.name.localeCompare(b.t.name));
const coverOptionLabel = (r) => `${r.t.name}${r.issue ? ` — ${r.issue.replace(/^\S+\s/, '')}` : ' — free'}`;

const CoverModal = ({ open, onClose, store, awayName, classes = [], prefill, editing, onApply, onClear }) => {
  const candidates = store.teachers.filter(t => t.name !== awayName && t.status !== 'invited');
  const blank = { teacherId:'', from:'', to:'', reason:'' };
  const [form, setForm] = React.useState(blank);
  React.useEffect(() => {
    if (open) setForm(prefill
      ? { teacherId: prefill.teacherId || '', from: prefill.from || '', to: prefill.to || '', reason: prefill.reason || '' }
      : blank);
  }, [open, prefill]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const picked = store.teachers.find(t => t.id === form.teacherId);
  const badRange = form.from && form.to && form.from > form.to;
  const valid = picked && form.from && form.to && !badRange;

  const apply = () => {
    if (!valid) return;
    onApply({ teacherId: picked.id, teacher: picked.name, from: form.from, to: form.to, reason: form.reason.trim() });
    onClose();
  };
  const remove = () => { onClear && onClear(); onClose(); };

  return (
    <Modal
      open={open} onClose={onClose}
      icon="teacher" iconColor={DS.warning}
      title={editing ? 'Edit cover' : 'Arrange cover'}
      subtitle={`Assign a stand-in to take ${classes.length === 1 ? 'this class' : `all of ${awayName}'s classes`} while ${awayName || 'the teacher'} is away.`}
      width={520}
      footer={<>
        {editing && onClear && <Btn variant="ghost" icon="x" onClick={remove} style={{ marginRight:'auto' }}>Remove cover</Btn>}
        <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" icon="check" onClick={apply} style={valid ? {} : { opacity:0.5, cursor:'not-allowed' }}>{editing ? 'Update cover' : 'Confirm cover'}</Btn>
      </>}
    >
      {/* Affected classes */}
      <div style={{ padding:'12px 14px', marginBottom:18, background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:10 }}>
        <div style={{ fontSize:11.5, color:DS.muted, textTransform:'uppercase', letterSpacing:0.4, marginBottom:8 }}>
          {classes.length} class{classes.length === 1 ? '' : 'es'} to cover
        </div>
        <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
          {classes.map(c => (
            <span key={c.id} style={{ fontSize:12, padding:'3px 9px', background:subjectColor(c.name)+'14', color:subjectColor(c.name), border:`1px solid ${subjectColor(c.name)}33`, borderRadius:14 }}>
              {c.name} · {c.day}
            </span>
          ))}
        </div>
      </div>

      <Field label="Cover teacher" required hint="Ranked by who is free for these sessions — from each teacher's availability, blackout dates and timetable.">
        <Select value={form.teacherId} onChange={e => set('teacherId', e.target.value)}>
          <option value="">Select a teacher…</option>
          {rankCoverCandidates(store, candidates, classes, form).map(r => <option key={r.t.id} value={r.t.id}>{coverOptionLabel(r)}</option>)}
        </Select>
      </Field>
      {picked && (() => {
        const r = rankCoverCandidates(store, [picked], classes, form)[0];
        return r && r.issue ? (
          <div style={{ display:'flex', gap:8, alignItems:'flex-start', padding:'9px 12px', margin:'-6px 0 14px', background:DS.warningBg, borderRadius:8, fontSize:12.5, color:DS.sub }}>
            <Icon name="alert" size={14} color={DS.warning} /><span>{r.issue}. You can still assign them.</span>
          </div>
        ) : null;
      })()}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
        <Field label="From" required><Input type="date" value={form.from} onChange={e => set('from', e.target.value)} icon="calendar" invalid={badRange} /></Field>
        <Field label="To" required error={badRange ? 'End is before start' : ''}><Input type="date" value={form.to} onChange={e => set('to', e.target.value)} icon="calendar" invalid={badRange} /></Field>
      </div>
      <Field label="Reason" hint="Optional — shows on the class and timetable.">
        <Input value={form.reason} onChange={e => set('reason', e.target.value)} placeholder="e.g. Annual leave / Sick" />
      </Field>
    </Modal>
  );
};

// Arrange cover across an away teacher's classes: ONE shared away window, but each
// class gets its own stand-in (or none) — so a multi-day absence can be split across
// several teachers. Builds a { [classId]: cover|null } map for store.setCoversForClasses.
const TeacherCoverModal = ({ open, onClose, store, teacher, classes = [], prefillWindow, prefillAssign, editing, onApply, onClear }) => {
  const awayName = teacher && teacher.name;
  const candidates = store.teachers.filter(t => t.name !== awayName && t.status !== 'invited');
  const [win, setWin] = React.useState({ from:'', to:'', reason:'' });
  const [assign, setAssign] = React.useState({}); // classId -> teacherId ('' = no cover)
  // Seed once per open. Deps are intentionally just [open] so an incidental parent
  // re-render (e.g. store refresh) can't wipe a half-finished assignment mid-edit.
  React.useEffect(() => {
    if (!open) return;
    setWin(prefillWindow ? { from: prefillWindow.from || '', to: prefillWindow.to || '', reason: prefillWindow.reason || '' } : { from:'', to:'', reason:'' });
    setAssign(prefillAssign ? { ...prefillAssign } : {});
  }, [open]);

  const setW   = (k, v) => setWin(w => ({ ...w, [k]: v }));
  const setOne = (cid, tid) => setAssign(a => ({ ...a, [cid]: tid }));
  const setAll = tid => setAssign(Object.fromEntries(classes.map(c => [c.id, tid])));
  const badRange = win.from && win.to && win.from > win.to;
  const assignedCount = classes.filter(c => assign[c.id]).length;
  const valid = win.from && win.to && !badRange && assignedCount > 0;

  const apply = () => {
    if (!valid) return;
    const map = {};
    classes.forEach(c => {
      const t = assign[c.id] && store.teachers.find(x => x.id === assign[c.id]);
      map[c.id] = t ? { teacherId: t.id, teacher: t.name, from: win.from, to: win.to, reason: win.reason.trim() } : null;
    });
    onApply(map);
    onClose();
  };
  const remove = () => { onClear && onClear(); onClose(); };

  return (
    <Modal
      open={open} onClose={onClose}
      icon="teacher" iconColor={DS.warning}
      title={editing ? 'Edit cover' : 'Arrange cover'}
      subtitle={`Set the away dates once, then choose a stand-in per class — each class can have a different cover while ${awayName || 'the teacher'} is away.`}
      width={600}
      footer={<>
        {editing && onClear && <Btn variant="ghost" icon="x" onClick={remove} style={{ marginRight:'auto' }}>Remove all cover</Btn>}
        <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" icon="check" onClick={apply} style={valid ? {} : { opacity:0.5, cursor:'not-allowed' }}>{editing ? 'Update cover' : `Confirm cover · ${assignedCount}/${classes.length}`}</Btn>
      </>}
    >
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
        <Field label="Away from" required><Input type="date" value={win.from} onChange={e => setW('from', e.target.value)} icon="calendar" invalid={badRange} /></Field>
        <Field label="Away until" required error={badRange ? 'End is before start' : ''}><Input type="date" value={win.to} onChange={e => setW('to', e.target.value)} icon="calendar" invalid={badRange} /></Field>
      </div>
      <Field label="Reason" hint="Optional — applies to every covered class.">
        <Input value={win.reason} onChange={e => setW('reason', e.target.value)} placeholder="e.g. Annual leave / Sick" />
      </Field>

      {/* Quick-fill, then tweak per class */}
      <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', margin:'2px 0 16px', background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:10 }}>
        <span style={{ fontSize:12.5, color:DS.muted, whiteSpace:'nowrap' }}>Set all to</span>
        <Select value="" onChange={e => { if (e.target.value) setAll(e.target.value === '__none__' ? '' : e.target.value); }} style={{ flex:1 }}>
          <option value="">Choose a teacher…</option>
          <option value="__none__">— No cover —</option>
          {candidates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </div>

      <FlowSection icon="users" title={`Cover by class · ${assignedCount}/${classes.length} assigned`} />
      {classes.length === 0 ? (
        <EmptyState icon="calendar" title="No classes to cover" message="This teacher isn't assigned to any classes yet." />
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:8, maxHeight:300, overflowY:'auto' }}>
          {classes.map(c => {
            const color = subjectColor(c.name);
            return (
              <div key={c.id} style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 12px', border:`1px solid ${DS.border}`, borderLeft:`3px solid ${color}`, borderRadius:10 }}>
                <div style={{ minWidth:0, flex:1 }}>
                  <div style={{ fontSize:13, fontWeight:600, color:DS.text, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{c.name}</div>
                  <div style={{ fontSize:11.5, color:DS.muted }}>{c.group} · {c.day} {c.time}</div>
                </div>
                <Select value={assign[c.id] || ''} onChange={e => setOne(c.id, e.target.value)} style={{ width:230, flexShrink:0 }}>
                  <option value="">— No cover —</option>
                  {rankCoverCandidates(store, candidates, [c], win).map(r => <option key={r.t.id} value={r.t.id}>{coverOptionLabel(r)}</option>)}
                </Select>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
};

// Admin class-detail tabs (D2 — read-mostly oversight). Same shared shell as the
// teacher class workspace (window.ClassDetailShell); the admin differs only in the
// tab SET, the banner actions and the tab CONTENT — never in layout or styling. The
// admin can VIEW lesson plans / homework but not author them; its write actions are
// the operational ones (edit details, assign teacher/cover, enrol/withdraw).
const ADMIN_CLASS_TABS = [
  { id:'overview',      label:'Overview',      icon:'chart' },
  { id:'roster',        label:'Roster',        icon:'users' },
  { id:'sessions',      label:'Sessions',      icon:'calendar' },
  { id:'plans',         label:'Lesson plans',  icon:'book' },
  { id:'homework',      label:'Homework',      icon:'clip' },
  { id:'stream',        label:'Stream',        icon:'megaphone' },
];

const DOW_INDEX = { Sunday:0, Monday:1, Tuesday:2, Wednesday:3, Thursday:4, Friday:5, Saturday:6 };
const CLASS_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtSessionDate = (d) => `${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]} ${d.getDate()} ${CLASS_MONTHS[d.getMonth()]}`;

// Materialise a session log for a class (no session store exists — the admin's real
// concern here is which registers are still open). Occurrences are the class's weekday
// stepped weekly around "today": past = delivered, future = scheduled. Register-taken
// is DERIVED (every past register taken except the most recent delivered one — the live
// gap the admin chases); a low-attendance class deterministically shows one older
// cancelled session. Attribution follows the live cover window. Stable per class.
const classSessionLog = (cls, cover, onCover, attendancePct = 100, past = 6, upcoming = 3) => {
  const dow = DOW_INDEX[cls.day];
  if (dow == null) return [];
  const today = new Date(todayISO() + 'T00:00:00');
  const anchor = new Date(today);
  anchor.setDate(anchor.getDate() - ((anchor.getDay() - dow + 7) % 7)); // most recent occurrence ≤ today
  const rnd = seededRand(cls.id + 'sessions');
  const dates = [];
  for (let i = past; i >= 1; i--) { const d = new Date(anchor); d.setDate(anchor.getDate() - i * 7); dates.push(d); }
  for (let i = 0; i <= upcoming; i++) { const d = new Date(anchor); d.setDate(anchor.getDate() + i * 7); dates.push(d); }
  const pastDates = dates.filter(d => d < today);
  const lastDelivered = pastDates.length ? pastDates[pastDates.length - 1].getTime() : null;
  return dates.map((d, i) => {
    const iso = d.toISOString().slice(0, 10);
    const inPast = d < today;
    // one older session cancelled for lower-attendance classes (deterministic)
    const cancelled = inPast && i === 0 && attendancePct < 85 && rnd() < 0.6;
    const status = cancelled ? 'cancelled' : inPast ? 'delivered' : 'scheduled';
    const registerTaken = status === 'delivered' ? d.getTime() !== lastDelivered : null;
    const covered = onCover && cover && iso >= cover.from && (!cover.to || iso <= cover.to);
    return {
      iso, label: fmtSessionDate(d), time: cls.time, status, registerTaken,
      teacher: covered ? cover.teacher : cls.teacher, covered: !!covered,
    };
  });
};

const ClassDetailPage = () => {
  const store = useAdminStore();
  const id = adminParam();
  const cls = store.classes.find(c => c.id === id);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [coverOpen, setCoverOpen] = React.useState(false);
  const [backgroundOpen, setBackgroundOpen] = React.useState(false);
  const [tab, setTab] = React.useState('overview');
  const [sessionDetail, setSessionDetail] = React.useState(null);

  // Re-sync per-class state when the opened class changes (the page stays mounted
  // on class→class navigation, so useState initialisers alone wouldn't refresh).
  React.useEffect(() => { setTab('overview'); setSessionDetail(null); setBackgroundOpen(false); }, [id]);

  if (!cls) return (
    <div style={pageFrame()}>
      <EmptyState icon="book" title="Class not found" message="This class may have been removed." action={<Btn variant="primary" onClick={() => adminNav('classes')}>Back to Classes</Btn>} />
    </div>
  );

  const color = subjectColor(cls.name);
  const teacher = store.teachers.find(t => t.name === cls.teacher);
  // Prefer the linked dimension ids (set by the create flow); fall back to the
  // legacy name-match so classes seeded before dimensions still resolve a subject.
  const subject   = store.subjects.find(s => s.id === cls.subjectId) || store.subjects.find(s => matchesSubject(s, [cls.name]));
  const yearGroup = store.yearGroups.find(y => y.id === cls.yearGroupId);
  const level     = store.levels.find(l => l.id === cls.levelId);
  const examBoard = store.examBoards.find(b => b.id === cls.examBoardId);
  const roster = store.students.filter(s => (s.classIds || []).includes(cls.id));
  const fill = cls.capacity ? Math.min(100, Math.round((cls.students / cls.capacity) * 100)) : 0;
  // The class's background, through the one read path (classCovers.jsx). A centre
  // admin may change any class's background.
  const background = window.allAcesCovers.classCover(cls, store.subjects);

  // Cover (substitute) state for this class.
  const cover = cls.cover;
  const onCover = coverActive(cls);
  const coverTeacher = cover && store.teachers.find(t => t.id === cover.teacherId);
  // Prefill the cover modal from an existing cover, else the regular teacher's next
  // booked holiday window — so "assign cover" lines up with when they're actually away.
  const teacherHoliday = teacher && (store.holidays[teacher.id] || []).find(h => !h.to || h.to >= todayISO());
  const coverPrefill = cover || (teacherHoliday ? { from: teacherHoliday.from, to: teacherHoliday.to, reason: teacherHoliday.reason } : null);

  // ── Derived rollups — every number traces to ground-truth records ──
  const rnd = seededRand(cls.id);
  // Class attainment from this class's assessment results (decision #50).
  const avgScore   = (window.allAcesScores && window.allAcesScores.classAttainment(cls.id).avg) || 0;
  const attendance = roster.length ? Math.round(roster.reduce((a, s) => a + (s.attendance || 0), 0) / roster.length) : 0;

  // Homework set for this class — the SAME source the teacher class workspace reads
  // (the homework store, via window.allAcesHomework), so admin and teacher never
  // disagree. Read-only: the admin views but never authors an assignment.
  const classHw = window.allAcesHomework ? window.allAcesHomework.listClassHomework(cls.group) : [];
  const hwCompletion = window.allAcesHomework
    ? window.allAcesHomework.getHomeworkCounts({ classLabel: cls.group }).submissionRate
    : 0;

  // Lesson plans recorded for this class — read straight from the plans store, keyed
  // by class group. Read-only (D2). State derives from the plan date vs today.
  // Planned lessons for THIS class id (decision #47) — each joins its reusable
  // lesson for the content; notes/reflection are this class's own.
  const plans = window.allAcesLessons ? window.allAcesLessons.deliveriesForClass(cls.id).map(d => {
    const l = window.allAcesLessons.getLesson(d.lessonId) || {};
    const owner = (store.teachers.find(t => t.id === l.ownerId) || {}).name || null;
    const nFiles = window.allAcesResources && window.allAcesResources.contextLinkCount ? window.allAcesResources.contextLinkCount('lesson', d.lessonId) : 0;
    return { ...d, lesson: l, owner, nFiles };
  }) : [];

  // Session log (derived — no session store; see helper). Register-taken is the
  // admin's real concern here.
  const sessions = classSessionLog(cls, cover, onCover, attendance);
  const delivered = sessions.filter(s => s.status === 'delivered').length;
  const scheduled = sessions.filter(s => s.status === 'scheduled').length;
  const openRegisters = sessions.filter(s => s.status === 'delivered' && s.registerTaken === false).length;

  // The class's Stream, as oversight: the teacher's stream posts (class_posts) AND
  // the class-scoped announcements (comms store), merged into one feed — two
  // stores, one rendering, the same merge the teacher's Stream tab shows. Without
  // the posts, an admin would read "0" here while the teacher's stream was full.
  // Read count + reach derived at render (window.classAnnouncementsFor).
  const centreId = (window.__getCentre && window.__getCentre()) || 'bm';
  const announcements = window.classAnnouncementsFor ? window.classAnnouncementsFor(centreId, cls.id) : [];
  const streamPosts = (window.classLS && window.classLS.getStream(cls.id)) || [];

  const weeks = ['W1','W2','W3','W4','W5','W6','W7','W8'];
  const scoreTrend = weeks.map((_, i) => Math.max(40, Math.min(98, (avgScore || 60) - 10 + i * 2 + Math.round((rnd() - 0.5) * 8))));

  const handleSave = data => store.updateClass(cls.id, data);
  const gridCols = { display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)', gap:18, alignItems:'start' };
  const span2 = { gridColumn:'1 / -1' };
  const gradeLevel = level ? level.name : (/A-?level/i.test(cls.name) ? 'A-Level' : /GCSE/i.test(cls.name) ? 'GCSE' : undefined);
  const fileSize = (b) => b == null ? '' : b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  const planState = (iso) => (iso && iso < todayISO()) ? { label:'Delivered', tone:'positive' } : { label:'Planned', tone:'info' };
  const nextSession = sessions.find(s => s.status === 'scheduled');

  const ClassDetailShell = window.ClassDetailShell;

  // ── Attention chips (D — named, deterministic, admin-only; never a numeric risk
  //    score or ranking, and never shown on a student surface) ──
  const attentionChips = (s) => {
    const out = [];
    if ((s.attendance || 0) < 80) out.push('Attendance below threshold');
    if ((s.hw || 0) < 50) out.push('Homework below threshold');
    return out;
  };

  // Cover banner shown above the shell banner (operational, live only).
  const coverBanner = onCover ? (
    <div style={{ display:'flex', gap:12, alignItems:'center', padding:'12px 16px', marginBottom:16, background:DS.warningBg, border:`1px solid ${DS.warningBorder}`, borderRadius:10 }}>
      <Icon name="teacher" size={18} color={DS.warning} />
      <div style={{ fontSize:13, color:DS.sub, lineHeight:1.5, flex:1 }}>
        <strong style={{ color:DS.text }}>{cls.teacher} is away</strong> — <strong style={{ color:DS.text }}>{onCover.teacher}</strong> is covering this class until {fmtDay(onCover.to)}{onCover.reason ? ` (${onCover.reason})` : ''}.
      </div>
      <Btn variant="secondary" small icon="edit" onClick={() => setCoverOpen(true)}>Manage</Btn>
    </div>
  ) : null;

  const bannerActions = (
    <div style={{ display:'flex', gap:8 }}>
      <Btn variant="secondary" icon="megaphone" small onClick={() => announceToClass(cls)}>Post announcement</Btn>
      <Btn variant="secondary" icon="message" small onClick={() => window.__navigate && window.__navigate('admin', 'comms:messages')}>Message class</Btn>
      <Btn variant="secondary" icon="edit" small onClick={() => setModalOpen(true)}>Edit class</Btn>
      <Btn variant="secondary" icon="image" small onClick={() => setBackgroundOpen(true)}>Change background</Btn>
    </div>
  );

  // ── Tab · Overview — KPI band + next session + recent activity + facts/teacher ──
  const tabOverview = (
    <div style={gridCols}>
      <Card title="Class performance" icon="chart" accent={DS.accent} style={span2}>
        <div style={{ padding:'16px 20px', display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(130px,1fr))', gap:12 }}>
          {profileKpiTile('Enrolled', `${cls.students}/${cls.capacity}`)}
          {profileKpiTile('Attendance', roster.length ? attendance + '%' : '—', attendance && attendance < 80 ? DS.danger : DS.success)}
          {profileKpiTile('HW completion', classHw.length ? hwCompletion + '%' : '—', hwCompletion && hwCompletion < 50 ? DS.danger : DS.success)}
          {profileKpiTile('Sessions', `${delivered}/${delivered + scheduled}`, undefined)}
        </div>
      </Card>

      <div style={{ display:'flex', flexDirection:'column', gap:18 }}>
        <Card title="Next session" icon="calendar" accent={DS.info}>
          <div style={{ padding:'16px 20px' }}>
            {nextSession ? (
              <div style={{ display:'flex', alignItems:'center', gap:14 }}>
                <div style={{ width:52, textAlign:'center', flexShrink:0, background:color+'14', borderRadius:10, padding:'8px 0' }}>
                  <div style={{ fontSize:20, fontWeight:800, color, lineHeight:1 }}>{nextSession.label.split(' ')[1]}</div>
                  <div style={{ fontSize:10, fontWeight:700, color, letterSpacing:'1px', marginTop:2 }}>{nextSession.label.split(' ')[2].toUpperCase()}</div>
                </div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:14, fontWeight:700, color:DS.text }}>{nextSession.label} · {nextSession.time}</div>
                  <div style={{ fontSize:12.5, color:DS.muted, marginTop:2 }}>{cls.room || 'No room'} · {nextSession.teacher}{nextSession.covered ? ' (cover)' : ''}</div>
                </div>
              </div>
            ) : <div style={{ fontSize:13, color:DS.faint }}>No scheduled sessions.</div>}
          </div>
        </Card>

        <Card title="Recent activity" icon="clock" accent={color}>
          <div>
            {(() => {
              const acts = [];
              sessions.filter(s => s.status === 'delivered').slice(-3).reverse().forEach(s => acts.push({ icon:'check', text:`Session delivered · ${s.label}`, meta: s.registerTaken ? 'Register taken' : 'Register not taken', tone: s.registerTaken ? DS.success : DS.warning }));
              classHw.slice(0, 2).forEach(h => acts.push({ icon:'clip', text:`Homework: ${h.title}`, meta:`Set ${h.set} · ${h.submitted}/${h.total} in`, tone: DS.muted }));
              announcements.slice(0, 2).forEach(a => acts.push({ icon:'megaphone', text:`Announcement: ${a.title}`, meta:`${a.authorName} · ${a.readCount}/${a.recipientCount} read`, tone: DS.muted }));
              return acts.length ? acts.slice(0, 6).map((a, i) => (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:11, padding:'11px 20px', borderTop: i ? `1px solid ${DS.border}` : 'none' }}>
                  <Icon name={a.icon} size={15} color={a.tone} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12.5, fontWeight:600, color:DS.text }}>{a.text}</div>
                    <div style={{ fontSize:11.5, color:a.tone === DS.warning ? DS.warning : DS.muted }}>{a.meta}</div>
                  </div>
                </div>
              )) : <div style={{ padding:'20px', fontSize:13, color:DS.faint }}>No recent activity.</div>;
            })()}
          </div>
        </Card>
      </div>

      <div style={{ display:'flex', flexDirection:'column', gap:18 }}>
        <Card title="Class details" icon="book" accent={color}>
          <div style={{ padding:'4px 20px 12px' }}>
            {profileFacts([
              ['Subject', subject ? subject.name : cls.name.replace(/^(GCSE|A-Level)\s/, '')],
              ['Year group', yearGroup ? yearGroup.name : cls.group],
              level && ['Level', level.name],
              examBoard && ['Exam board', examBoard.name],
              ['Schedule', `${cls.day} · ${cls.time}`],
              ['Room', cls.room || '—'],
              ['Capacity', `${cls.students} / ${cls.capacity} (${fill}% full)`],
              cls.description && ['Description', cls.description],
            ])}
          </div>
        </Card>

        <Card title="Teacher" icon="user" accent="#DB2777">
          <div style={{ padding:'14px 20px 16px' }}>
            {teacher ? (
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                  <Avatar name={teacher.name} size={44} color={teacher.color} />
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontSize:14, fontWeight:700, color:DS.text }}>{teacher.name}</div>
                    <div style={{ fontSize:12, color:DS.muted, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{teacher.email || '—'}</div>
                  </div>
                </div>
                <Btn variant="secondary" icon="user" onClick={() => adminNav('teacher_profile', teacher.id)}>View teacher</Btn>
              </div>
            ) : <div style={{ fontSize:13, color:DS.faint }}>No teacher assigned.</div>}

            <div style={{ marginTop:16, paddingTop:16, borderTop:`1px solid ${DS.border}` }}>
              {cover ? (
                <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:11 }}>
                    <Avatar name={cover.teacher} size={38} color={coverTeacher && coverTeacher.color} />
                    <div style={{ minWidth:0, flex:1 }}>
                      <div style={{ fontSize:10.5, color:DS.muted, textTransform:'uppercase', letterSpacing:0.5, fontWeight:600 }}>Cover teacher</div>
                      <div style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>{cover.teacher}</div>
                      <div style={{ fontSize:12, color:DS.muted }}>{fmtRange(cover.from, cover.to)}</div>
                    </div>
                    <Badge variant={onCover ? 'warning' : 'default'}>{onCover ? 'Active' : 'Scheduled'}</Badge>
                  </div>
                  {cover.reason && <div style={{ fontSize:12, color:DS.muted }}>{cover.reason}</div>}
                  <div style={{ display:'flex', gap:8 }}>
                    <Btn variant="secondary" icon="edit" small onClick={() => setCoverOpen(true)} style={{ flex:1 }}>Edit cover</Btn>
                    <Btn variant="ghost" icon="x" small onClick={() => store.clearCover(cls.id)}>Remove</Btn>
                  </div>
                </div>
              ) : teacher ? (
                <Btn variant="secondary" icon="teacher" onClick={() => setCoverOpen(true)} style={{ width:'100%' }}>Assign cover teacher</Btn>
              ) : null}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );

  // ── Tab · Roster — enrolled students with attention chips + withdraw ──
  const tabRoster = (
    <Card title={`Enrolled students · ${roster.length}`} icon="users" accent={DS.accent} actions={
      <Btn variant="secondary" icon="users" small onClick={() => adminNav('class_roster', cls.id)}>Manage roster</Btn>
    }>
      {roster.length === 0 ? (
        <EmptyState icon="graduation" title="No students enrolled" message="Add already signed-up students from the class roster." action={<Btn variant="primary" icon="users" small onClick={() => adminNav('class_roster', cls.id)}>Manage roster</Btn>} />
      ) : (
        <Table
          cols={['Student','Attendance','HW %','Grade','Guardian','']}
          rows={roster.map(s => {
            const chips = attentionChips(s);
            const attn = window.studentAttainment(s);
            const grade = attn == null ? '—' : window.allAcesStudent ? window.allAcesStudent.formatGrade(attn, gradeLevel) : attn;
            return [
              <div>
                <button onClick={() => adminNav('student_profile', s.id)} style={{ background:'none', border:'none', padding:0, cursor:'pointer', textAlign:'left' }}>
                  <span style={{ fontSize:13, fontWeight:600, color:DS.accent }}>{studentName(s)}</span>
                </button>
                <div style={{ fontSize:11, color:DS.muted }}>{s.year}</div>
                {chips.length > 0 && (
                  <div style={{ display:'flex', gap:5, flexWrap:'wrap', marginTop:4 }}>
                    {chips.map(c => <span key={c} style={{ fontSize:10.5, fontWeight:600, color:DS.warning, background:DS.warningBg, border:`1px solid ${DS.warningBorder}`, padding:'1px 7px', borderRadius:999 }}>{c}</span>)}
                  </div>
                )}
              </div>,
              <span style={{ fontSize:13, fontWeight:600, color: s.attendance < 80 ? DS.danger : DS.success }}>{s.attendance}%</span>,
              <span style={{ fontSize:13, fontWeight:600, color: s.hw < 50 ? DS.danger : DS.success }}>{s.hw}%</span>,
              <span style={{ fontSize:13, fontWeight:700, color:DS.text }}>{grade}</span>,
              <div style={{ fontSize:12, color:DS.muted, lineHeight:1.4 }}>
                <div style={{ color:DS.sub }}>{s.guardianName || '—'}</div>
                <div>{s.guardianPhone || s.guardianEmail || ''}</div>
              </div>,
              <div style={{ display:'flex', gap:4, justifyContent:'flex-end' }}>
                <Btn variant="ghost" icon="eye" small onClick={() => adminNav('student_profile', s.id)}>View</Btn>
                <Btn variant="ghost" icon="x" small onClick={() => { if (window.confirm(`Withdraw ${studentName(s)} from ${cls.name}?`)) store.removeFromClass(cls.id, s.id); }}>Withdraw</Btn>
              </div>,
            ];
          })}
        />
      )}
    </Card>
  );

  // ── Tab · Sessions — derived log, register-taken is the admin's concern ──
  const tabSessions = (
    <div>
      <div style={{ display:'flex', gap:14, marginBottom:18, flexWrap:'wrap' }}>
        <Card style={{ flex:1, minWidth:150 }}><div style={{ padding:'14px 18px' }}>{profileKpiTile('Delivered', delivered)}</div></Card>
        <Card style={{ flex:1, minWidth:150 }}><div style={{ padding:'14px 18px' }}>{profileKpiTile('Scheduled', scheduled)}</div></Card>
        <Card style={{ flex:1, minWidth:150 }}><div style={{ padding:'14px 18px' }}>{profileKpiTile('Open registers', openRegisters, openRegisters ? DS.warning : DS.success)}</div></Card>
      </div>
      <Card title="Sessions" icon="calendar" accent={DS.info}>
        {sessions.length === 0 ? (
          <EmptyState icon="calendar" title="No sessions" message="This class has no scheduled day." />
        ) : (
          <Table
            cols={['Date','Time','Teacher','Register','Status']}
            rows={sessions.slice().reverse().map(s => [
              <button onClick={() => setSessionDetail(s)} style={{ background:'none', border:'none', padding:0, cursor:'pointer', textAlign:'left' }}>
                <span style={{ fontSize:13, fontWeight:600, color:DS.accent }}>{s.label}</span>
              </button>,
              <span style={{ fontSize:13, color:DS.muted }}>{s.time}</span>,
              <span style={{ fontSize:13, color:DS.sub }}>{s.teacher}{s.covered ? <span style={{ color:DS.warning, fontWeight:600 }}> · cover</span> : ''}</span>,
              s.registerTaken == null
                ? <span style={{ fontSize:12.5, color:DS.faint }}>—</span>
                : <StatusPill status={s.registerTaken ? 'Taken' : 'Not taken'} tone={s.registerTaken ? 'positive' : 'warning'} />,
              <StatusPill status={s.status === 'delivered' ? 'Delivered' : s.status === 'cancelled' ? 'Cancelled' : 'Scheduled'} tone={s.status === 'delivered' ? 'positive' : s.status === 'cancelled' ? 'negative' : 'info'} />,
            ])}
          />
        )}
      </Card>
    </div>
  );

  // ── Tab · Lesson plans (read-only oversight; no authoring — D2) ──
  const tabPlans = (
    <Card title={`Lesson plans · ${plans.length}`} icon="book" accent={color}>
      {plans.length === 0 ? (
        <EmptyState icon="book" title="No lesson plans recorded for this class yet" message="Lesson plans are authored by the class teacher; there is nothing to show here yet." />
      ) : (
        <div>
          {plans.map((p, i) => {
            const st = planState(p.date);
            return (
              <div key={p.id} style={{ padding:'16px 20px', borderTop: i ? `1px solid ${DS.border}` : 'none', display:'flex', gap:16, alignItems:'flex-start' }}>
                <div style={{ width:52, textAlign:'center', flexShrink:0 }}>
                  <div style={{ fontSize:11, color:DS.muted, textTransform:'uppercase', fontWeight:600 }}>{CLASS_MONTHS[Number((p.date || '').slice(5, 7)) - 1] || ''}</div>
                  <div style={{ fontSize:22, fontWeight:800, color, lineHeight:1 }}>{Number((p.date || '').slice(8, 10)) || ''}</div>
                </div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <div style={{ fontSize:14, fontWeight:700, color:DS.text }}>{p.lesson.title || 'Untitled lesson'}</div>
                    <StatusPill status={st.label} tone={st.tone} />
                  </div>
                  <div style={{ fontSize:12, color:DS.muted, marginTop:2 }}>{[p.lesson.topic, p.lesson.duration ? `${p.lesson.duration} min` : null, p.owner, p.nFiles ? `${p.nFiles} file${p.nFiles === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')}</div>
                  {p.notes && <div style={{ fontSize:12.5, color:DS.sub, marginTop:8, lineHeight:1.5 }}><strong style={{ fontWeight:600 }}>Notes:</strong> {p.notes}</div>}
                  {p.lesson.objectives && <div style={{ fontSize:12.5, color:DS.sub, marginTop:8, lineHeight:1.5, display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{p.lesson.objectives.replace(/•/g, '').replace(/\n/g, ' ').trim()}</div>}
                  {p.reflection && <div style={{ fontSize:12.5, color:DS.sub, marginTop:6, fontStyle:'italic' }}>“{p.reflection}”</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );

  // ── Tab · Homework (read-only; routes into the homework surface, doesn't rebuild it) ──
  const tabHomework = (
    <Card title={`Homework · ${classHw.length}`} icon="notebook_pen" accent="#0891B2">
      {classHw.length === 0 ? (
        <EmptyState icon="notebook_pen" title="No homework set for this class yet" message="Assignments are set by the class teacher on the Homework page." />
      ) : (
        <Table
          cols={['Assignment','Targets','Submitted','Marked','Avg','Due']}
          rows={classHw.map(h => [
            <button onClick={() => window.__navigate && window.__navigate('admin', 'reports')} style={{ background:'none', border:'none', padding:0, cursor:'pointer', textAlign:'left' }}>
              <span style={{ fontSize:13, fontWeight:600, color:DS.text }}>{h.title}</span>
            </button>,
            <span style={{ fontSize:12.5, color:DS.muted }}>Whole class</span>,
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{ width:54, height:6, background:DS.surface, borderRadius:3, overflow:'hidden' }}>
                <div style={{ width:`${h.total ? Math.round((h.submitted/h.total)*100) : 0}%`, height:'100%', background:DS.accent }} />
              </div>
              <span style={{ fontSize:12.5, color:DS.sub, fontVariantNumeric:'tabular-nums' }}>{h.submitted}/{h.total}</span>
            </div>,
            <span style={{ fontSize:12.5, color:DS.sub, fontVariantNumeric:'tabular-nums' }}>{h.marked}/{h.total}</span>,
            h.avgScore != null ? <ScorePill score={h.avgScore} /> : <span style={{ fontSize:12.5, color:DS.faint }}>—</span>,
            <span style={{ fontSize:12.5, color:DS.muted }}>{h.due}</span>,
          ])}
        />
      )}
    </Card>
  );

  // ── Tab · Stream (posts + class announcements, one feed; read-only oversight) ──
  // Pinned announcements lead; everything else is newest-first by when it was posted.
  const feed = [
    ...announcements.map(a => ({ kind:'announcement', at:new Date(a.createdAt).getTime(), a })),
    ...streamPosts.map(p => ({ kind:'post', at:p.at, p })),
  ].sort((x, y) => ((y.kind === 'announcement' && y.a.pinned) - (x.kind === 'announcement' && x.a.pinned)) || (y.at - x.at));
  const tabStream = (
    <Card title={`Stream · ${streamPosts.length} post${streamPosts.length === 1 ? '' : 's'} · ${announcements.length} announcement${announcements.length === 1 ? '' : 's'}`} icon="megaphone" accent={DS.accent}
      actions={[<Btn key="ann" variant="secondary" small icon="megaphone" onClick={() => announceToClass(cls)}>Post announcement</Btn>]}>
      {feed.length === 0 ? (
        <EmptyState icon="megaphone" title="Nothing in this class's stream yet" message="Posts from the teacher and announcements to this class will appear here." />
      ) : (
        <div>
          {feed.map((f, i) => f.kind === 'announcement' ? (
            <div key={'a' + f.a.id} style={{ padding:'15px 20px', borderTop: i ? `1px solid ${DS.border}` : 'none' }}>
              <div style={{ display:'flex', alignItems:'flex-start', gap:12 }}>
                <div style={{ width:36, height:36, borderRadius:'50%', flexShrink:0, background:DS.accentLight, color:DS.accent, display:'flex', alignItems:'center', justifyContent:'center' }}><Icon name="megaphone" size={16} /></div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                    <span style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>{f.a.title}</span>
                    <Badge variant="accent">Announcement</Badge>
                    {f.a.pinned && <Badge variant="default">Pinned</Badge>}
                    {f.a.requiresAck && <Badge variant="warning">Ack required</Badge>}
                  </div>
                  <div style={{ fontSize:11.5, color:DS.muted, marginTop:1 }}>{f.a.authorName} · {fmtDay(f.a.createdAt.slice(0, 10))}</div>
                  <div style={{ fontSize:12.5, color:DS.sub, marginTop:8, lineHeight:1.5 }}>{f.a.body}</div>
                </div>
                <div style={{ textAlign:'right', flexShrink:0 }}>
                  <div style={{ fontSize:16, fontWeight:800, color:DS.text, fontVariantNumeric:'tabular-nums' }}>{f.a.readCount}/{f.a.recipientCount}</div>
                  <div style={{ fontSize:10.5, color:DS.faint, textTransform:'uppercase', letterSpacing:0.5 }}>Read</div>
                </div>
              </div>
            </div>
          ) : (
            <div key={'p' + f.p.id} style={{ padding:'15px 20px', borderTop: i ? `1px solid ${DS.border}` : 'none' }}>
              <div style={{ display:'flex', alignItems:'flex-start', gap:12 }}>
                <Avatar name={f.p.author} size={36} color={color} />
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                    <span style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>{f.p.author}</span>
                    <Badge variant="default">Post</Badge>
                  </div>
                  <div style={{ fontSize:11.5, color:DS.muted, marginTop:1 }}>{fmtDay(new Date(f.p.at).toISOString().slice(0, 10))}</div>
                  <div style={{ fontSize:12.5, color:DS.sub, marginTop:8, lineHeight:1.5, whiteSpace:'pre-wrap' }}>{f.p.text}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );

  const tabBody = { overview:tabOverview, roster:tabRoster, sessions:tabSessions, plans:tabPlans, homework:tabHomework, stream:tabStream };

  return (
    <div style={{ ...pageFrame({ flush: true }), height:'calc(100vh - 52px)', overflow:'auto' }}>
      <ClassDetailShell
        onBack={() => adminNav('classes')} backLabel="Classes"
        color={color} cover={background}
        chips={[subject && subject.name, level && level.name, examBoard && examBoard.name, cls.status === 'paused' ? 'Paused' : 'Active', `${cls.students}/${cls.capacity}`]}
        title={cls.name} subtitle={`${cls.group} · ${cls.day} ${cls.time} · ${cls.room || 'No room'} · ${cls.teacher}`}
        bannerRight={bannerActions} preBanner={coverBanner}
        tabs={ADMIN_CLASS_TABS} activeTab={tab} onTab={setTab}
      >
        {tabBody[tab]}
      </ClassDetailShell>

      <ClassFormModal open={modalOpen} onClose={() => setModalOpen(false)} onSave={handleSave} store={store} teachers={store.teachers} editing={cls} />
      <ClassBackgroundDialog open={backgroundOpen} onClose={() => setBackgroundOpen(false)}
        cover={background} classId={cls.id} subjectName={window.allAcesCovers.coverSubjectName(cls, store.subjects)}
        title={cls.name} subtitle={`${cls.group} · ${cls.day} ${cls.time} · ${cls.room || 'No room'} · ${cls.teacher}`}
        onSave={sel => store.setClassBackground(cls.id, sel, { role: 'admin' })} />
      <CoverModal open={coverOpen} onClose={() => setCoverOpen(false)} store={store} awayName={cls.teacher} classes={[cls]}
        prefill={coverPrefill} editing={!!cover} onApply={cv => store.setCover(cls.id, cv)} onClear={() => store.clearCover(cls.id)} />

      <SlideOver open={!!sessionDetail} onClose={() => setSessionDetail(null)} title={sessionDetail ? sessionDetail.label : 'Session'} subtitle={cls.name} icon="calendar" iconColor={color}>
        {sessionDetail && (
          <div style={{ padding:'8px 4px', display:'flex', flexDirection:'column', gap:0 }}>
            {profileFacts([
              ['Class', cls.name],
              ['Date', sessionDetail.label],
              ['Time', sessionDetail.time],
              ['Room', cls.room || '—'],
              ['Teacher', sessionDetail.teacher + (sessionDetail.covered ? ' (cover)' : '')],
              ['Status', sessionDetail.status.charAt(0).toUpperCase() + sessionDetail.status.slice(1)],
              sessionDetail.registerTaken != null && ['Register', sessionDetail.registerTaken ? 'Taken' : 'Not taken'],
            ])}
            {sessionDetail.status === 'delivered' && sessionDetail.registerTaken === false && (
              <div style={{ marginTop:14 }}>
                <Btn variant="secondary" icon="check" onClick={() => { setSessionDetail(null); window.__navigate && window.__navigate('admin', 'attendance'); }}>Open attendance</Btn>
              </div>
            )}
          </div>
        )}
      </SlideOver>
    </div>
  );
};

// ─── Teacher helpers ─────────────────────────────────────────────────────────────
const SUBJECT_OPTIONS = ['Mathematics','Further Maths','English Literature','Science / Biology','Chemistry / Physics','History / RS','Computer Science','Geography','Languages','Physics','Chemistry','Biology'];
const TEACHER_TITLES = ['Mr','Mrs','Ms','Dr','Miss'];

// Normalise a teacher's subjects to an array (older records carry a single string).
const teacherSubjects = t => Array.isArray(t.subjects) ? t.subjects : (t.subject ? t.subject.split('/').map(s => s.trim()) : []);

// ─── Add Teacher — single-page onboarding form ───────────────────────────────────
const TEACHER_CONTRACTS = ['Full-time', 'Part-time', 'Hourly', 'Contract'];
const TEACHER_PAY_PERIODS = [
  { id: 'year', label: 'Year', suffix: '' }, { id: 'month', label: 'Month', suffix: '/month' },
  { id: 'hour', label: 'Hour', suffix: '/hr' }, { id: 'session', label: 'Session', suffix: '/session' },
];
// Temporary password: unambiguous characters, crypto-random where available.
const pfGenPassword = (n = 12) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  const buf = new Uint32Array(n);
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
  else for (let i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 4294967295);
  return Array.from(buf, v => chars[v % chars.length]).join('');
};
const pfUsernameFrom = (first, last) => [first, last].map(s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean).join('.');

const TEACHER_FORM_INIT = () => ({
  title: 'Mr', firstName: '', lastName: '', gender: '', dob: '', photo: '', photoName: '',
  email: '', phoneCode: '+44', phone: '', address: '',
  emergencyName: '', emergencyRelation: '', emergencyCode: '+44', emergencyPhone: '',
  subjects: [], qualifications: '', previousInstitution: '', contract: 'Full-time', startDate: pfTodayISO(),
  role: 'teacher', username: '', usernameEdited: false, accessMethod: 'invite', tempPassword: pfGenPassword(),
  salaryAmount: '', salaryPeriod: 'year', niNumber: '', bankName: '', sortCode: '', accountNumber: '',
  dbsNumber: '', dbsIssued: '', cv: null, idDoc: null, dbsDoc: null,
});

const AddTeacherPage = () => {
  const store = useAdminStore();
  // The temporary password never goes into the saved draft.
  const draft = usePfDraft('addTeacher', TEACHER_FORM_INIT(), ['tempPassword']);
  const { form, setForm } = draft;
  const [touched, setTouched] = React.useState(false);
  const [fileErrs, setFileErrs] = React.useState({});
  const [showPw, setShowPw] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggle = (k, v) => setForm(f => ({ ...f, [k]: f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v] }));
  usePageTrail([{ label: 'Add teacher' }]);

  // A draft restored without its password gets a fresh one.
  React.useEffect(() => { if (!form.tempPassword) set('tempPassword', pfGenPassword()); }, []);

  const teacherRef = React.useMemo(() => pfNextRef('TCH', 3, store.teachers.map(t => t.staffNumber)), [store.teachers]);
  const autoUsername = pfUsernameFrom(form.firstName, form.lastName);
  const username = form.usernameEdited ? form.username : autoUsername;
  const takenUsernames = React.useMemo(() => new Set(store.teachers.flatMap(t => [
    t.account && t.account.username, (t.email || '').split('@')[0].toLowerCase(),
  ]).filter(Boolean)), [store.teachers]);
  const emailTaken = !!form.email.trim() && store.teachers.some(t => (t.email || '').toLowerCase() === form.email.trim().toLowerCase());

  const ni = form.niNumber.replace(/\s+/g, '').toUpperCase();
  const errs = {
    firstName: !form.firstName.trim() ? 'First name is required' : '',
    lastName: !form.lastName.trim() ? 'Last name is required' : '',
    photo: fileErrs.photo || '',
    email: !form.email.trim() ? 'Email is required' : !pfEmailOk(form.email) ? 'Enter a valid email address' : emailTaken ? 'A teacher with this email already exists' : '',
    phone: !pfPhoneOk(form.phone) ? 'Enter a valid phone number' : '',
    ...pfEmergencyErrs(form),
    subjects: form.subjects.length === 0 ? 'Select at least one subject' : '',
    username: !username ? 'Choose a username' : !/^[a-z0-9._-]{3,}$/.test(username) ? 'Use 3+ lowercase letters, numbers, dots or dashes' : takenUsernames.has(username) ? 'That username is already taken' : '',
    salaryAmount: form.salaryAmount && !/^\d[\d,]*(\.\d{1,2})?$/.test(form.salaryAmount.trim()) ? 'Enter an amount, e.g. 42,000' : '',
    niNumber: ni && !/^[A-Z]{2}\d{6}[A-D]$/.test(ni) ? 'Enter a valid NI number, e.g. QQ 12 34 56 C' : '',
    sortCode: form.sortCode && !/^\d{2}-?\d{2}-?\d{2}$/.test(form.sortCode.trim()) ? 'Sort code is 6 digits, e.g. 20-00-00' : '',
    accountNumber: form.accountNumber && !/^\d{8}$/.test(form.accountNumber.trim()) ? 'Account number is 8 digits' : '',
    cv: fileErrs.cv || '', idDoc: fileErrs.idDoc || '', dbsDoc: fileErrs.dbsDoc || '',
  };
  const errorCount = Object.values(errs).filter(Boolean).length;
  const show = touched;
  const bad = k => show && !!errs[k];
  const aria = k => (bad(k) ? 'true' : undefined);

  const onPhoto = (file, err) => {
    setFileErrs(e => ({ ...e, photo: err || '' }));
    if (!file) return;
    pfDownscaleImage(file).then(data => {
      if (!data) { setFileErrs(e => ({ ...e, photo: 'That image couldn’t be read — try a JPG or PNG.' })); return; }
      setForm(f => ({ ...f, photo: data, photoName: file.name }));
    });
  };
  const onDoc = key => (file, err) => {
    setFileErrs(e => ({ ...e, [key]: err || '' }));
    if (file) set(key, pfFileMeta(file));
  };
  const clearDoc = key => () => { setFileErrs(e => ({ ...e, [key]: '' })); set(key, null); };

  const regenerate = () => { set('tempPassword', pfGenPassword()); setCopied(false); };
  const copyPw = () => {
    try { navigator.clipboard.writeText(form.tempPassword); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch (e) {}
  };

  const saveDraft = () => { setTouched(false); draft.saveDraft(); };
  const cancel = () => adminNav('teachers');

  const submit = () => {
    setTouched(true);
    if (errorCount) { pfScrollToFirstError(); return; }
    const first = form.firstName.trim(), last = form.lastName.trim();
    const name = `${form.title} ${first} ${last}`.trim();
    const period = TEACHER_PAY_PERIODS.find(p => p.id === form.salaryPeriod) || TEACHER_PAY_PERIODS[0];
    const amount = form.salaryAmount.trim();
    const invite = form.accessMethod === 'invite';
    const today = pfTodayISO();
    store.addTeacher({
      title: form.title, firstName: first, lastName: last, name, staffNumber: teacherRef,
      gender: form.gender, dob: form.dob, photo: form.photo || '',
      subject: form.subjects.join(' / '), subjects: form.subjects,
      email: form.email.trim(), phone: pfJoinPhone(form.phoneCode, form.phone), address: form.address.trim(),
      emergencyContact: form.emergencyName.trim() ? { name: form.emergencyName.trim(), relation: form.emergencyRelation, phone: pfJoinPhone(form.emergencyCode, form.emergencyPhone) } : null,
      qualifications: form.qualifications.trim(), previousInstitution: form.previousInstitution.trim(),
      role: form.role, contract: form.contract, startDate: form.startDate,
      // `salary` stays the display string the profile reads; amount/period are the parts.
      salary: amount ? `£${amount}${period.suffix}` : '', salaryAmount: amount, salaryPeriod: form.salaryPeriod,
      payroll: { niNumber: ni, bankName: form.bankName.trim(), sortCode: form.sortCode.trim(), accountNumber: form.accountNumber.trim() },
      dbs: (form.dbsNumber.trim() || form.dbsIssued) ? { number: form.dbsNumber.trim(), issuedOn: form.dbsIssued } : null,
      documents: { cv: form.cv, id: form.idDoc, dbs: form.dbsDoc },
      status: 'active', classes: 0, students: 0, hwToMark: 0, attendance: 100, rating: 0,
      joined: 'Joined ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      color: TEACHER_PALETTE[Math.floor(Math.random() * TEACHER_PALETTE.length)],
      // The login is separate from the staff record: invited until they accept the
      // email, or pending until they first sign in with the temporary password.
      account: {
        status: invite ? 'invited' : 'pending', setupMethod: invite ? 'pending' : 'temp-password',
        username, invitedOn: today, employmentType: form.contract, internalNotes: '',
        ...(invite && window.genToken ? { inviteToken: window.genToken('tok') } : {}),
        ...(invite ? {} : { mustChangePassword: true }),
      },
    });
    draft.clearDraft();
    adminNav('teachers');
  };

  const left = (<>
    <PfCard title="Personal information">
      <PfGrid cols="110px 1fr 1fr">
        <Field label="Title">
          <Select value={form.title} onChange={e => set('title', e.target.value)}>{TEACHER_TITLES.map(t => <option key={t}>{t}</option>)}</Select>
        </Field>
        <Field label="First name" required error={bad('firstName') && errs.firstName}>
          <Input value={form.firstName} onChange={e => set('firstName', e.target.value)} placeholder="First name"
            invalid={bad('firstName')} aria-invalid={aria('firstName')} style={pfInvalidBg(bad('firstName'))} />
        </Field>
        <Field label="Last name" required error={bad('lastName') && errs.lastName}>
          <Input value={form.lastName} onChange={e => set('lastName', e.target.value)} placeholder="Last name"
            invalid={bad('lastName')} aria-invalid={aria('lastName')} style={pfInvalidBg(bad('lastName'))} />
        </Field>
      </PfGrid>
      <PfGrid cols="1fr 1fr 1.4fr">
        <Field label="Gender">
          <Select value={form.gender} onChange={e => set('gender', e.target.value)}>
            <option value="">Select…</option>
            {PF_GENDERS.map(g => <option key={g}>{g}</option>)}
          </Select>
        </Field>
        <Field label="Date of birth">
          <Input type="date" value={form.dob} onChange={e => set('dob', e.target.value)} />
        </Field>
        <Field label="Profile photo" error={bad('photo') && errs.photo} hint="Upload a clear photo (JPG/PNG, max 2 MB)">
          <PfFile label="photo" accept="image/jpeg,image/png" maxMB={2} fileName={form.photoName} thumb={form.photo}
            placeholder="No photo chosen" invalid={!!fileErrs.photo} onPick={onPhoto}
            onClear={() => { setFileErrs(e => ({ ...e, photo: '' })); setForm(f => ({ ...f, photo: '', photoName: '' })); }} />
        </Field>
      </PfGrid>
    </PfCard>

    <PfCard title="Contact information">
      <PfGrid cols="1.2fr 1fr">
        <Field label="Email address" required error={bad('email') && errs.email}>
          <Input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="teacher@school.ac.uk"
            invalid={bad('email')} aria-invalid={aria('email')} style={pfInvalidBg(bad('email'))} />
        </Field>
        <Field label="Phone number" error={bad('phone') && errs.phone}>
          <PfPhone code={form.phoneCode} number={form.phone} onCode={v => set('phoneCode', v)} onNumber={v => set('phone', v)} invalid={bad('phone')} />
        </Field>
      </PfGrid>
      <Field label="Address">
        <Input value={form.address} onChange={e => set('address', e.target.value)} placeholder="Street, town, postcode" />
      </Field>
      <PfEmergency form={form} set={set} show={show} errs={errs} />
    </PfCard>

    <PfCard title="Professional information">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 1px minmax(0,1fr)', gap: '0 20px' }}>
        <div>
          <Field label="Teacher ID" hint="Auto-generated"><PfAuto value={teacherRef} /></Field>
          <Field label="Start date">
            <Input type="date" value={form.startDate} onChange={e => set('startDate', e.target.value)} />
          </Field>
          <Field label="Employment type">
            <Select value={form.contract} onChange={e => set('contract', e.target.value)}>{TEACHER_CONTRACTS.map(c => <option key={c}>{c}</option>)}</Select>
          </Field>
          <Field label="Qualifications">
            <Input value={form.qualifications} onChange={e => set('qualifications', e.target.value)} placeholder="e.g. PGCE, BSc Mathematics" />
          </Field>
        </div>
        <div style={{ background: DS.border, marginBottom: 16 }} />
        <div>
          <Field label="Subjects taught" required error={bad('subjects') && errs.subjects}>
            <PfChips options={SUBJECT_OPTIONS} selected={form.subjects} onToggle={s => toggle('subjects', s)} invalid={bad('subjects')} />
          </Field>
          <Field label="Previous institution">
            <Input value={form.previousInstitution} onChange={e => set('previousInstitution', e.target.value)} placeholder="e.g. Leeds Grammar School" />
          </Field>
        </div>
      </div>
    </PfCard>
  </>);

  const right = (<>
    <PfCard title="Account & access">
      <Field label="Username" required error={bad('username') && errs.username}
        hint={!bad('username') ? (form.usernameEdited ? 'Custom username' : 'Auto-generated from the name — you can change it') : null}>
        <Input value={username} onChange={e => setForm(f => ({ ...f, username: e.target.value.toLowerCase(), usernameEdited: true }))}
          placeholder="first.last" invalid={bad('username')} aria-invalid={aria('username')} style={pfInvalidBg(bad('username'))} />
      </Field>
      <Field label="Role">
        <Select value={form.role} onChange={e => set('role', e.target.value)}>
          <option value="teacher">Teacher</option><option value="lead">Lead Teacher</option><option value="admin">Teacher + Admin</option>
        </Select>
      </Field>
      <Field label="How they sign in">
        <Segmented fullWidth value={form.accessMethod} onChange={v => set('accessMethod', v)}
          options={[{ id: 'invite', label: 'Email invite' }, { id: 'password', label: 'Temporary password' }]} />
      </Field>
      {form.accessMethod === 'invite' ? (
        <div style={{ display: 'flex', gap: 9, padding: '10px 12px', marginBottom: 16, borderRadius: 9, background: DS.surface, border: `1px solid ${DS.border}`, fontSize: 12.5, color: DS.sub, lineHeight: 1.45 }}>
          <Icon name="mail" size={15} color={DS.accent} />
          <span>We’ll email {form.email.trim() || 'them'} a link to set their own password.</span>
        </div>
      ) : (<>
        <Field label="Password" hint="Share it securely — they must change it at first sign-in">
          <div style={{ position: 'relative' }}>
            <Input value={form.tempPassword} readOnly type={showPw ? 'text' : 'password'}
              style={{ background: DS.surface, fontFamily: showPw ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'inherit', paddingRight: 70 }} />
            <div style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', display: 'flex', gap: 2 }}>
              <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} title={showPw ? 'Hide' : 'Show'} onClick={() => setShowPw(v => !v)}
                style={{ padding: 5, border: 'none', background: 'none', cursor: 'pointer', color: showPw ? DS.accent : DS.faint, display: 'flex' }}><Icon name="eye" size={15} /></button>
              <button type="button" aria-label="Copy password" title={copied ? 'Copied' : 'Copy'} onClick={copyPw}
                style={{ padding: 5, border: 'none', background: 'none', cursor: 'pointer', color: copied ? DS.success : DS.faint, display: 'flex' }}><Icon name={copied ? 'check' : 'copy'} size={15} /></button>
            </div>
          </div>
        </Field>
        <button type="button" onClick={regenerate} style={{
          width: '100%', padding: '9px 12px', marginBottom: 16, borderRadius: 8, border: `1px solid ${DS.accentBorder}`,
          background: DS.accentLight, color: DS.accent, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
        }}><Icon name="zap" size={14} />Regenerate password</button>
      </>)}
    </PfCard>

    <PfCard title="Payroll & administration">
      <Field label="Salary / rate" error={bad('salaryAmount') && errs.salaryAmount}>
        <div style={{ display: 'flex', alignItems: 'stretch', borderRadius: 8, overflow: 'hidden', border: `1px solid ${bad('salaryAmount') ? DS.dangerBorder : DS.border}`, background: bad('salaryAmount') ? DS.dangerBg : DS.bg }}>
          <span style={{ display: 'flex', alignItems: 'center', padding: '0 0 0 12px', fontSize: 13.5, color: DS.muted }}>£</span>
          <input aria-label="Salary amount" aria-invalid={aria('salaryAmount')} inputMode="decimal" value={form.salaryAmount}
            onChange={e => set('salaryAmount', e.target.value)} placeholder="42,000"
            style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', padding: '9px 8px', fontSize: 13.5, color: DS.text, fontFamily: 'inherit' }} />
          <div style={{ position: 'relative', borderLeft: `1px solid ${DS.border}` }}>
            <select aria-label="Pay period" value={form.salaryPeriod} onChange={e => set('salaryPeriod', e.target.value)} style={{
              appearance: 'none', border: 'none', background: 'transparent', height: '100%', padding: '9px 28px 9px 12px',
              fontSize: 13, color: DS.muted, cursor: 'pointer', outline: 'none', fontFamily: 'inherit',
            }}>{TEACHER_PAY_PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
            <div style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', color: DS.faint, pointerEvents: 'none', display: 'flex' }}><Icon name="chevron_d" size={13} /></div>
          </div>
        </div>
      </Field>
      <Field label="National Insurance number" error={bad('niNumber') && errs.niNumber}>
        <Input value={form.niNumber} onChange={e => set('niNumber', e.target.value.toUpperCase())} placeholder="QQ 12 34 56 C"
          invalid={bad('niNumber')} aria-invalid={aria('niNumber')} style={pfInvalidBg(bad('niNumber'))} />
      </Field>
      <PfSubhead>Bank account details</PfSubhead>
      <Field label="Bank name">
        <Input value={form.bankName} onChange={e => set('bankName', e.target.value)} placeholder="e.g. Barclays" />
      </Field>
      <PfGrid cols="1fr 1.3fr">
        <Field label="Sort code" error={bad('sortCode') && errs.sortCode}>
          <Input value={form.sortCode} onChange={e => set('sortCode', e.target.value)} placeholder="20-00-00" inputMode="numeric"
            invalid={bad('sortCode')} aria-invalid={aria('sortCode')} style={pfInvalidBg(bad('sortCode'))} />
        </Field>
        <Field label="Account number" error={bad('accountNumber') && errs.accountNumber}>
          <Input value={form.accountNumber} onChange={e => set('accountNumber', e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="12345678" inputMode="numeric"
            invalid={bad('accountNumber')} aria-invalid={aria('accountNumber')} style={pfInvalidBg(bad('accountNumber'))} />
        </Field>
      </PfGrid>
    </PfCard>

    <PfCard title="Documents & checks">
      <Field label="CV / résumé" error={bad('cv') && errs.cv} hint="PDF or DOCX, max 5 MB">
        <PfFile label="CV" accept=".pdf,.doc,.docx" maxMB={5} fileName={form.cv && form.cv.name} placeholder="No file chosen"
          invalid={!!fileErrs.cv} onPick={onDoc('cv')} onClear={clearDoc('cv')} />
      </Field>
      <Field label="Proof of ID / right to work" error={bad('idDoc') && errs.idDoc} hint="Passport, BRP or driving licence — JPG/PNG/PDF, max 3 MB">
        <PfFile label="ID document" accept="image/jpeg,image/png,.pdf" maxMB={3} fileName={form.idDoc && form.idDoc.name} placeholder="You haven’t uploaded a file yet"
          invalid={!!fileErrs.idDoc} onPick={onDoc('idDoc')} onClear={clearDoc('idDoc')} />
      </Field>
      <PfSubhead>DBS check</PfSubhead>
      <PfGrid cols="1.3fr 1fr">
        <Field label="Certificate number">
          <Input value={form.dbsNumber} onChange={e => set('dbsNumber', e.target.value.replace(/\D/g, '').slice(0, 12))} placeholder="12 digits" inputMode="numeric" />
        </Field>
        <Field label="Issue date">
          <Input type="date" value={form.dbsIssued} onChange={e => set('dbsIssued', e.target.value)} />
        </Field>
      </PfGrid>
      <Field label="DBS certificate" error={bad('dbsDoc') && errs.dbsDoc} hint="JPG/PNG/PDF, max 3 MB">
        <PfFile label="DBS certificate" accept="image/jpeg,image/png,.pdf" maxMB={3} fileName={form.dbsDoc && form.dbsDoc.name} placeholder="No file chosen"
          invalid={!!fileErrs.dbsDoc} onPick={onDoc('dbsDoc')} onClear={clearDoc('dbsDoc')} />
      </Field>
    </PfCard>
  </>);

  return (
    <div style={{ ...pageFrame(), maxWidth: 1320 }}>
      <PfHeader title="Add new teacher" backLabel="Staff" onBack={cancel} onCancel={cancel}
        onDraft={saveDraft} onSave={submit} saveLabel="Save & add teacher"
        savedAt={draft.savedAt} errorCount={show ? errorCount : 0} />
      <PfDraftBanner restored={draft.restored} onDiscard={() => { draft.discardDraft(); setFileErrs({}); }} />
      <PfColumns left={left} right={right} />
    </div>
  );
};

// ─── Teacher attendance helpers ──────────────────────────────────────────────────
const isoDate = d => d.toISOString().slice(0, 10);
const todayISO = () => isoDate(new Date());
const fmtDay = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short' });
const fmtRange = (from, to) => from && to ? `${fmtDay(from)} → ${fmtDay(to)}` : (from ? `from ${fmtDay(from)}` : to ? `until ${fmtDay(to)}` : 'no dates set');

// ── Cover (substitute teacher) resolution ────────────────────────────────────
// A class always keeps its regular `teacher`; `cls.cover` (set by admin) names a
// stand-in for a [from,to] window. Cover is "active" only within that window on
// the given date — so it kicks in automatically while the teacher is away and
// lifts itself once the window passes, with no manual revert.
const coverActive = (cls, dateISO = todayISO()) => {
  const cv = cls && cls.cover;
  if (!cv || !cv.teacher) return null;
  if (cv.from && dateISO < cv.from) return null;
  if (cv.to && dateISO > cv.to) return null;
  return cv;
};
// Who actually teaches this class on `dateISO` — the cover if active, else regular.
// The canonical resolver any view can use to ask "who's taking this session now".
const effectiveTeacher = (cls, dateISO = todayISO()) => {
  const cv = coverActive(cls, dateISO);
  return cv ? cv.teacher : cls.teacher;
};

// ─── Teacher attendance — DERIVED from the class register ───────────────────────
// Staff attendance is not a second, parallel register an admin ticks off each
// morning. It is a consequence of whether a teacher's rostered sessions actually
// ran with them in the room — and the class register already records exactly that:
// attendance.jsx stores `submittedBy`, the delivering adult chosen when a register
// is confirmed. Reading it back means there is ONE record of who taught what, and
// no way for the two to contradict each other.
//
// Per session on a teacher's classes:
//   taught     — a register exists and this teacher delivered it
//   covered    — a register exists but a colleague delivered it, or a cover was
//                active on that class that day
//   leave      — the date sits inside a booked holiday → excluded entirely
//   no_record  — the session passed with no register at all
//
// Rate = taught / (taught + covered): of the sessions we hold evidence for, how
// many did this teacher take. A missing register is NOT scored as an absence — we
// don't know what happened, and inferring one from the centre's own paperwork gap
// would put a mark on a teacher's record that nothing supports. It surfaces
// separately, as a gap for the admin to chase.
const TEACHER_ATT_WINDOW = 35;   // days of history the rate is computed over

const TEACHER_ATT_OUTCOME = {
  taught:    { label: 'Taught',      tone: 'success' },
  covered:   { label: 'Covered',     tone: 'warning' },
  leave:     { label: 'On leave',    tone: 'info'    },
  no_record: { label: 'No register', tone: 'danger'  },
  upcoming:  { label: 'Upcoming',    tone: 'default' },
  cancelled: { label: 'Cancelled',   tone: 'default' },
};

// One pass over every centre session, bucketed by the ROSTERED teacher — so the
// Teachers list costs the same as a single profile rather than one materialisation
// per row. Returns { [teacherId]: record }.
const teacherAttendanceMap = (store, att, now) => {
  const out = {};
  (store.teachers || []).forEach(t => {
    out[t.id] = { pct: null, taught: 0, covered: 0, leave: 0, noRecord: 0, upcoming: 0, evidence: 0, rows: [] };
  });
  if (!att || !window.materialiseSessions) return out;

  const byName = {};
  (store.teachers || []).forEach(t => { byName[t.name] = t; });
  const nameById = {};
  (store.teachers || []).forEach(t => { nameById[t.id] = t.name; });

  const classes = (store.classes || []).filter(c => c.status !== 'archived' && byName[c.teacher]);
  if (!classes.length) return out;

  const sessions = window.materialiseSessions(classes, window.REGISTER_SETTINGS, now, att,
    { backDays: TEACHER_ATT_WINDOW, fwdDays: 7 });

  sessions.forEach(s => {
    const teacher = byName[s.teacher];
    if (!teacher) return;
    const rec = out[teacher.id];
    const holidays = store.holidays[teacher.id] || [];
    const onLeave = holidays.some(h => (!h.from || s.dateISO >= h.from) && (!h.to || s.dateISO <= h.to));
    const state = s.derived.state;

    let outcome, deliveredBy = null;
    if (state === 'cancelled')                          outcome = 'cancelled';
    else if (state === 'upcoming' || state === 'open_live') outcome = 'upcoming';
    else if (onLeave)                                   outcome = 'leave';
    else if (state === 'recorded') {
      const by = s.register_submitted_by;
      const cover = coverActive(s.cls, s.dateISO);
      const colleague = (by && by !== teacher.id) || (cover && cover.teacher !== teacher.name);
      outcome = colleague ? 'covered' : 'taught';
      deliveredBy = colleague ? ((by && nameById[by]) || (cover && cover.teacher) || 'A colleague') : teacher.name;
    } else outcome = 'no_record';                        // awaiting or lapsed

    rec.rows.push({ session: s, outcome, deliveredBy });
    if (outcome === 'taught') rec.taught++;
    else if (outcome === 'covered') rec.covered++;
    else if (outcome === 'leave') rec.leave++;
    else if (outcome === 'no_record') rec.noRecord++;
    else if (outcome === 'upcoming') rec.upcoming++;
  });

  Object.values(out).forEach(rec => {
    rec.evidence = rec.taught + rec.covered;
    rec.pct = rec.evidence ? Math.round((rec.taught / rec.evidence) * 100) : null;
    rec.rows.sort((a, b) => b.session.starts_at - a.session.starts_at);
  });
  return out;
};

// The store/clock plumbing every caller of the map needs, in one hook. attendance.jsx
// loads AFTER this file, so both globals are read at render time, never at load.
const useTeacherAttendance = (store) => {
  const att = window.useAttendanceStore ? window.useAttendanceStore() : null;
  const now = window.getNow ? window.getNow() : Date.now();
  return React.useMemo(() => teacherAttendanceMap(store, att, now),
    [store.teachers, store.classes, store.holidays, att && att.submissions, now]);
};

// A teacher's rate as display text — never a bare 0% when there's simply nothing on
// record, which would read as "never turns up" rather than "nothing to show yet".
const teacherAttPct = (rec) => (rec && rec.pct != null) ? `${rec.pct}%` : '—';
const teacherAttTone = (rec) => {
  if (!rec || rec.pct == null) return DS.muted;
  return rec.pct >= 95 ? DS.success : rec.pct >= 85 ? DS.warning : DS.danger;
};
const teacherAttHint = (rec) => {
  if (!rec || !rec.evidence) return 'No registers on record for this teacher yet';
  const bits = [`${rec.taught} taught`, rec.covered ? `${rec.covered} covered by a colleague` : null,
    rec.leave ? `${rec.leave} on leave` : null, rec.noRecord ? `${rec.noRecord} with no register` : null];
  return `Last ${TEACHER_ATT_WINDOW} days — ` + bits.filter(Boolean).join(' · ');
};


// ─── Teacher profile / details — schedule, attendance, holidays, edit ────────────
// Same underline tab strip + fixed two-pane shell as the student profile and
// class detail, so every admin detail page shares one layout.
const TEACHER_PROFILE_TABS = [
  { id:'overview',   label:'Overview',   icon:'chart' },
  { id:'classes',    label:'Classes',    icon:'book' },
  { id:'attendance', label:'Attendance', icon:'calendar' },
  { id:'cover',      label:'Cover',      icon:'teacher' },
  { id:'holidays',   label:'Holidays',   icon:'clock' },
  { id:'availability', label:'Availability', icon:'calendar' },
];

// ─── Teaching availability (decision #55) ─────────────────────────────────────────
// Weekly windows a teacher can teach + dated blackouts. Set by the teacher, visible
// to and overridable by the admin, and ADVISORY: Create-a-class warns and the cover
// picker ranks by it; nothing is blocked. A teacher who never set it gets no warnings
// (unknown is not "unavailable"). Replaces the dead per-teacher "working hours".
const AV_DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const avMinutes = (hhmm) => { const p = String(hhmm || '0:0').split(':').map(Number); return (p[0] || 0) * 60 + (p[1] || 0); };
const avSplit = (time) => { const p = String(time || '').split(/[–—-]/).map(s => s.trim()); return { start: p[0] || '', end: p[1] || '' }; };
const teacherAvailability = (store, teacherId) => ((store && store.availability) || {})[teacherId] || null;
const avFirst = (t) => String((t && t.name) || 'This teacher').split(' ')[0];

// Advisory reason a teacher can't take a slot, or null. `from`/`to` (ISO dates)
// bring blackout dates into play — a recurring class with no dates checks only
// the weekly pattern.
const availabilityIssue = (store, teacher, slot) => {
  const av = teacher && teacherAvailability(store, teacher.id);
  if (!av) return null;
  const s = slot || {};
  if (s.from || s.to) {
    const bo = (av.blackouts || []).find(b => (!s.to || b.from <= s.to) && (!s.from || b.to >= s.from));
    if (bo) return `${avFirst(teacher)} is unavailable ${fmtRange(bo.from, bo.to)}${bo.note ? ` (${bo.note})` : ''}`;
  }
  if (!s.day) return null;
  const wins = (av.weekly || {})[s.day] || [];
  if (!wins.length) return `${avFirst(teacher)} doesn't teach on ${s.day}s`;
  if (s.start && s.end) {
    const a = avMinutes(s.start), b = avMinutes(s.end);
    if (!wins.some(w => avMinutes(w.from) <= a && avMinutes(w.to) >= b)) {
      const part = a >= 16 * 60 ? 'evenings' : a < 12 * 60 ? 'mornings' : 'afternoons';
      return `${avFirst(teacher)} doesn't teach ${s.day} ${part} (available ${wins.map(w => `${w.from}–${w.to}`).join(', ')})`;
    }
  }
  return null;
};
// Already teaching another class in that slot? (a double-booking, not availability)
const teachingClash = (store, teacher, slot, exceptClassId) => {
  if (!teacher || !slot || !slot.day || !slot.start || !slot.end) return null;
  const a = avMinutes(slot.start), b = avMinutes(slot.end);
  const hit = (store.classes || []).find(c => c.id !== exceptClassId && c.status !== 'archived' && c.day === slot.day
    && (c.teacher === teacher.name || (c.cover && c.cover.teacher === teacher.name && (!slot.from || !c.cover.to || c.cover.to >= slot.from)))
    && (() => { const t = avSplit(c.time); return avMinutes(t.start) < b && avMinutes(t.end) > a; })());
  return hit ? `${avFirst(teacher)} already teaches ${hit.name} (${hit.group}) ${hit.day} ${hit.time}` : null;
};

// Weekly windows + blackout dates. One window per day keeps it quick to fill in;
// `value` null = never set.
const AvailabilityEditor = ({ value, onChange }) => {
  const weekly = (value && value.weekly) || {};
  const blackouts = (value && value.blackouts) || [];
  const [bo, setBo] = React.useState({ from:'', to:'', note:'' });
  const emit = (patch) => onChange({ weekly, blackouts, ...patch });
  const setDay = (day, win) => emit({ weekly: { ...weekly, [day]: win ? [win] : [] } });
  return (
    <div>
      <div style={{ fontSize:12, fontWeight:600, color:DS.muted, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:6 }}>Weekly pattern</div>
      {AV_DAYS.map((day, i) => {
        const win = (weekly[day] || [])[0] || null;
        return (
          <div key={day} style={{ display:'flex', alignItems:'center', gap:12, padding:'8px 0', borderTop: i ? `1px solid ${DS.border}` : 'none' }}>
            <label style={{ display:'flex', alignItems:'center', gap:9, width:140, cursor:'pointer', fontSize:13, color: win ? DS.text : DS.muted }}>
              <input type="checkbox" checked={!!win} onChange={e => setDay(day, e.target.checked ? { from:'09:00', to:'17:00' } : null)} />
              {day}
            </label>
            {win ? (
              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                <Input type="time" value={win.from} onChange={e => setDay(day, { ...win, from: e.target.value })} style={{ width:110 }} />
                <span style={{ fontSize:12, color:DS.faint }}>to</span>
                <Input type="time" value={win.to} onChange={e => setDay(day, { ...win, to: e.target.value })} style={{ width:110 }} />
              </div>
            ) : <span style={{ fontSize:12.5, color:DS.faint }}>Not available</span>}
          </div>
        );
      })}
      <div style={{ fontSize:12, fontWeight:600, color:DS.muted, textTransform:'uppercase', letterSpacing:'0.06em', margin:'18px 0 6px' }}>Dates I can't teach</div>
      {blackouts.length === 0 && <div style={{ fontSize:12.5, color:DS.faint, padding:'4px 0 8px' }}>None — add exam marking weeks, appointments or other commitments.</div>}
      {blackouts.map(b => (
        <div key={b.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 0', borderTop:`1px solid ${DS.border}` }}>
          <Icon name="calendar" size={14} color={DS.faint} />
          <span style={{ flex:1, fontSize:13, color:DS.text }}>{fmtRange(b.from, b.to)}{b.note ? <span style={{ color:DS.muted }}> · {b.note}</span> : null}</span>
          <button onClick={() => emit({ blackouts: blackouts.filter(x => x.id !== b.id) })} style={{ background:'none', border:'none', cursor:'pointer', color:DS.faint, padding:4 }}><Icon name="x" size={14} /></button>
        </div>
      ))}
      <div style={{ display:'grid', gridTemplateColumns:'150px 150px 1fr auto', gap:8, alignItems:'center', marginTop:8 }}>
        <Input type="date" value={bo.from} onChange={e => setBo(x => ({ ...x, from: e.target.value }))} />
        <Input type="date" value={bo.to} onChange={e => setBo(x => ({ ...x, to: e.target.value }))} />
        <Input value={bo.note} onChange={e => setBo(x => ({ ...x, note: e.target.value }))} placeholder="Reason (optional)" />
        <Btn variant="secondary" icon="plus" small onClick={() => {
          if (!bo.from) return;
          const to = bo.to && bo.to >= bo.from ? bo.to : bo.from;
          emit({ blackouts: [...blackouts, { id:'bo' + Date.now(), from: bo.from, to, note: bo.note.trim() }] });
          setBo({ from:'', to:'', note:'' });
        }}>Add</Btn>
      </div>
    </div>
  );
};

const TeacherProfilePage = () => {
  const store = useAdminStore();
  const id = adminParam();
  const teacher = store.teachers.find(t => t.id === id);
  const [editing, setEditing] = React.useState(false);
  const [form, setForm] = React.useState(null);
  const [tab, setTab] = React.useState('overview');
  const [holiday, setHoliday] = React.useState({ from:'', to:'', reason:'' });
  const [coverOpen, setCoverOpen] = React.useState(false);
  const [offboardOpen, setOffboardOpen] = React.useState(false);
  // Attendance is READ from the class register, never written into a second staff
  // register (see teacherAttendanceMap). Called before the not-found / not-loaded
  // early returns below, because a hook may not run conditionally.
  const attByTeacher = useTeacherAttendance(store);

  React.useEffect(() => { if (teacher && !form) setForm({ ...teacher, subjects: teacherSubjects(teacher) }); }, [teacher]);

  // Staff › <name> › <tab>. The name crumb returns to the profile's own landing tab.
  usePageTrail([
    { label: teacher ? teacher.name : 'Staff member', onClick: editing ? () => setEditing(false) : () => setTab('overview') },
    { label: editing ? 'Edit' : ((TEACHER_PROFILE_TABS.find(t => t.id === tab) || {}).label) },
  ]);

  if (!teacher) return (
    <div style={pageFrame()}>
      <EmptyState icon="user" title="Teacher not found" action={<Btn variant="primary" onClick={() => adminNav('teachers')}>Back to Teachers</Btn>} />
    </div>
  );
  if (!form) return null;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggle = (k, v) => setForm(f => ({ ...f, [k]: f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v] }));
  const save = () => { store.updateTeacher(teacher.id, { ...form, subject: form.subjects.join(' / ') }); setEditing(false); };
  const cancel = () => { setForm({ ...teacher, subjects: teacherSubjects(teacher) }); setEditing(false); };

  const attRec = attByTeacher[teacher.id] || { rows: [], evidence: 0, pct: null, taught: 0, covered: 0, leave: 0, noRecord: 0 };
  const teacherClasses = store.classes.filter(c => c.teacher === teacher.name);
  const holidays = store.holidays[teacher.id] || [];

  // Cover across this teacher's classes — each class can have its OWN stand-in, so
  // we summarise the set rather than assume one cover teacher.
  const coveredClasses = teacherClasses.filter(c => c.cover);
  const coverNames = [...new Set(coveredClasses.map(c => c.cover.teacher))];
  const liveCover  = teacherClasses.some(c => coverActive(c));
  // Distinct away windows in play (the flow shares one, but be robust to mixed).
  const coverRanges = [...new Set(coveredClasses.map(c => `${c.cover.from}|${c.cover.to}`))];
  const coverReasons = [...new Set(coveredClasses.map(c => c.cover.reason).filter(Boolean))];
  const windowLabel = coverRanges.length === 1 && coveredClasses.length
    ? fmtRange(coveredClasses[0].cover.from, coveredClasses[0].cover.to)
    : 'various dates';
  // Modal seed: shared away window (existing cover → next booked holiday) + the
  // per-class teacher already assigned to each covered class.
  const nextHoliday = holidays.find(h => !h.to || h.to >= todayISO());
  const seedCover = coveredClasses[0] && coveredClasses[0].cover;
  const coverWindow = seedCover
    ? { from: seedCover.from, to: seedCover.to, reason: seedCover.reason }
    : (nextHoliday ? { from: nextHoliday.from, to: nextHoliday.to, reason: nextHoliday.reason } : null);
  const seedAssign = {};
  coveredClasses.forEach(c => { seedAssign[c.id] = c.cover.teacherId; });

  const status = STATUS_META[teacher.status] || STATUS_META.active;
  const gridCols = { display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)', gap:18, alignItems:'start' };
  const span2 = { gridColumn:'1 / -1' };

  // ── Header — back + hero card, shared by view and edit modes ──
  const header = (
    <>
      <FlowHeader title={teacher.name} subtitle={teacherSubjects(teacher).join(' · ') || 'No subjects'} onBack={() => adminNav('teachers')} backLabel="Staff" />
      <Card style={{ marginBottom: editing ? 20 : 16 }}>
        <div style={{ padding:'22px 24px', display:'flex', alignItems:'center', gap:18 }}>
          <Avatar name={teacher.name} size={64} color={teacher.color} />
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:20, fontWeight:700, color:DS.text }}>{teacher.name}</div>
            <div style={{ fontSize:13, color:DS.muted, marginTop:2 }}>{teacher.email} {teacher.phone ? `· ${teacher.phone}` : ''}</div>
            <div style={{ marginTop:8, display:'flex', gap:6, flexWrap:'wrap', alignItems:'center' }}>
              <Badge variant={status.variant}>{status.label}</Badge>
              {teacherSubjects(teacher).map(s => <span key={s} style={{ fontSize:11.5, padding:'3px 9px', background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:14, color:DS.sub }}>{s}</span>)}
            </div>
          </div>
          <div style={{ display:'flex', gap:8 }}>
            {editing
              ? <><Btn variant="ghost" onClick={cancel}>Cancel</Btn><Btn variant="primary" icon="check" onClick={save}>Save Changes</Btn></>
              : <>
                  {teacher.status === 'inactive'
                    ? <Btn variant="secondary" icon="user" onClick={() => {
                        store.updateTeacher(teacher.id, { status: 'active' });
                        const rid = window.allAcesResources && window.allAcesResources.staffIdByName(teacher.name);
                        if (rid && window.allAcesResources.reactivate) window.allAcesResources.reactivate(rid);
                      }}>Reactivate</Btn>
                    : <Btn variant="secondary" icon="logout" onClick={() => {
                        store.updateTeacher(teacher.id, { status: 'inactive' });
                        const rid = window.allAcesResources && window.allAcesResources.staffIdByName(teacher.name);
                        if (rid && window.allAcesResources.deactivate) window.allAcesResources.deactivate(rid);
                        setOffboardOpen(true);
                      }}>Deactivate</Btn>}
                  <Btn variant="secondary" icon="message" onClick={() => window.__navigate && window.__navigate('admin', 'comms:messages')}>Message</Btn>
                  <Btn variant="primary" icon="edit" onClick={() => setEditing(true)}>Edit Details</Btn>
                </>}
          </div>
        </div>
      </Card>

      {/* Offboarding — the leaver's resource counts split by visibility + a single
          "Release restricted to the centre" action (§5.4). Ownership never transfers. */}
      <Modal open={offboardOpen} onClose={() => setOffboardOpen(false)} title={`Offboarding — ${teacher.name}`} icon="logout" width={520}
        subtitle="Their teaching continues to be attributed to them. Decide what happens to their files.">
        {window.OffboardResourcesStep
          ? <window.OffboardResourcesStep
              staffId={window.allAcesResources && window.allAcesResources.staffIdByName(teacher.name)}
              staffName={teacher.name}
              onDone={() => setOffboardOpen(false)} />
          : null}
      </Modal>
    </>
  );

  // ── LEFT (fixed): contact + employment facts, kept to hand while the tabs scroll ──
  const aside = (
    <aside style={{ width:336, flexShrink:0, overflow:'auto', display:'flex', flexDirection:'column', gap:16, paddingTop:2, paddingRight:2, paddingBottom:24 }}>
      <Card title="Contact Details" icon="user" accent={DS.info}>
        <div style={{ padding:'4px 20px 12px' }}>
          {profileFacts([
            ['Email', teacher.email || '—'],
            ['Phone', teacher.phone || '—'],
            ['Address', teacher.address || '—'],
            ['Qualifications', teacher.qualifications || '—'],
          ])}
          <div style={{ display:'flex', gap:8, marginTop:12 }}>
            <Btn variant="secondary" small icon="mail" style={{ flex:1, justifyContent:'center' }}>Email</Btn>
            <Btn variant="secondary" small icon="phone" style={{ flex:1, justifyContent:'center' }}>Call</Btn>
          </div>
        </div>
      </Card>

      <Card title="Employment" icon="invoice" accent="#7C3AED">
        <div style={{ padding:'4px 20px 12px' }}>
          {profileFacts([
            ['Role', teacher.role === 'lead' ? 'Lead Teacher' : teacher.role === 'admin' ? 'Teacher + Admin' : 'Teacher'],
            ['Contract', teacher.contract || '—'],
            teacher.startDate && ['Start date', teacher.startDate],
            teacher.salary && ['Salary / rate', teacher.salary],
            ['Joined', teacher.joined || '—'],
          ])}
        </div>
      </Card>
    </aside>
  );

  // ── Tab 1 · Overview — headline stats + today's register + cover status ──
  const tabOverview = (
    <div style={gridCols}>
      <Card title="At a glance" icon="chart" accent={DS.accent} style={span2}>
        <div style={{ padding:'16px 20px', display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(130px,1fr))', gap:12 }}>
          {profileKpiTile('Classes', teacherClasses.length)}
          {profileKpiTile('Students', teacher.students || 0, DS.info)}
          {profileKpiTile('Sessions taught', teacherAttPct(attRec), teacherAttTone(attRec))}
          {profileKpiTile('Holidays booked', holidays.length)}
        </div>
      </Card>

      <Card title="Register record" icon="check" accent={DS.success}
        actions={<span style={{ fontSize:12, color:DS.muted }}>last {TEACHER_ATT_WINDOW} days</span>}>
        <div style={{ padding:'16px 20px' }}>
          {attRec.evidence ? (
            <div style={{ display:'flex', gap:18, flexWrap:'wrap' }}>
              {[['Taught', attRec.taught, DS.success], ['Covered', attRec.covered, attRec.covered ? DS.warning : DS.muted],
                ['On leave', attRec.leave, DS.muted], ['No register', attRec.noRecord, attRec.noRecord ? DS.danger : DS.muted]].map(([l, v, c]) => (
                <div key={l}>
                  <div style={{ fontSize:22, fontWeight:700, color:c, lineHeight:1, fontVariantNumeric:'tabular-nums' }}>{v}</div>
                  <div style={{ fontSize:11.5, color:DS.muted, marginTop:4 }}>{l}</div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize:13, color:DS.muted, lineHeight:1.5 }}>
              No registers on record yet. This fills in as {teacher.name}'s sessions are taken on the Attendance screen.
            </div>
          )}
        </div>
      </Card>

      <Card title="Cover Status" icon="teacher" accent={DS.warning}>
        <div style={{ padding:'16px 20px' }}>
          {coveredClasses.length ? (
            <div style={{ display:'flex', alignItems:'center', gap:11 }}>
              <div style={{ width:38, height:38, borderRadius:9, background:DS.warningBg, color:DS.warning, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="teacher" size={18} /></div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:600, color:DS.text }}>
                  {coverNames.length === 1 ? `${coverNames[0]} is covering` : `${coverNames.length} teachers covering ${coveredClasses.length} classes`}
                </div>
                <div style={{ fontSize:12, color:DS.muted }}>{windowLabel}</div>
              </div>
              <Badge variant={liveCover ? 'warning' : 'default'}>{liveCover ? 'Active now' : 'Scheduled'}</Badge>
            </div>
          ) : (
            <div style={{ fontSize:13, color:DS.muted, lineHeight:1.5 }}>No cover arranged — use the Cover tab to assign a stand-in while {teacher.name} is away.</div>
          )}
        </div>
      </Card>
    </div>
  );

  // ── Tab 2 · Classes — weekly schedule ──
  const tabClasses = (
    <div style={gridCols}>
      <Card title={`Weekly Schedule · ${teacherClasses.length}`} icon="book" accent="#7C3AED" style={span2}>
        <div style={{ padding:'8px 0' }}>
            {teacherClasses.length ? teacherClasses.map((c, i) => (
              <button key={c.id} onClick={() => adminNav('class_detail', c.id)} style={{ width:'100%', textAlign:'left', background:'none', border:'none', cursor:'pointer', display:'flex', alignItems:'center', gap:14, padding:'14px 24px', borderBottom: i < teacherClasses.length-1 ? `1px solid ${DS.border}` : 'none' }}>
                <div style={{ width:40, height:40, borderRadius:10, background:subjectColor(c.name)+'18', color:subjectColor(c.name), display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="book" size={18} /></div>
                <div style={{ flex:1 }}><div style={{ fontSize:14, fontWeight:600, color:DS.accent }}>{c.name}</div><div style={{ fontSize:12, color:DS.muted }}>{c.group} · {c.room || 'No room'}</div></div>
                <div style={{ textAlign:'right' }}><div style={{ fontSize:13, fontWeight:600, color:DS.text }}>{c.day}</div><div style={{ fontSize:12, color:DS.muted }}>{c.time}</div></div>
              </button>
            )) : <EmptyState icon="calendar" title="No classes scheduled" message="Assign this teacher to a class to populate their schedule." />}
        </div>
      </Card>
    </div>
  );

  // ── Tab 3 · Attendance — the register record, read-only ──
  // Every row traces to a real session and its register. Nothing on this tab is
  // editable: correcting a teacher's attendance means correcting (or unlocking)
  // the register for that session, on the Attendance screen, where it is audited.
  const attRows = attRec.rows.filter(r => r.outcome !== 'upcoming');
  const tabAttendance = (
    <div style={gridCols}>
      <Card title="Register record" icon="calendar" accent={DS.success} style={span2}
        actions={<span style={{ fontSize:12, color:DS.muted }}>{teacherAttPct(attRec)} of {attRec.evidence} session{attRec.evidence === 1 ? '' : 's'} on record · last {TEACHER_ATT_WINDOW} days</span>}>
        <div style={{ padding:'12px 20px 4px', fontSize:12.5, color:DS.muted, lineHeight:1.5 }}>
          Derived from the class register — a session counts as taught when {teacher.name} submitted its register.
          Sessions with no register aren’t counted against {teacher.name}; they’re a gap to chase on{' '}
          <button onClick={() => window.__navigate && window.__navigate('admin', 'attendance')} style={{ background:'none', border:'none', padding:0, cursor:'pointer', color:DS.accent, fontSize:12.5, fontWeight:600 }}>Attendance</button>.
        </div>
        <div style={{ padding:'4px 0' }}>
          {attRows.length === 0 ? (
            <EmptyState icon="calendar" title="Nothing on record" message="No past sessions for this teacher in the last few weeks." />
          ) : attRows.slice(0, 24).map((r, i) => {
            const meta = TEACHER_ATT_OUTCOME[r.outcome] || TEACHER_ATT_OUTCOME.upcoming;
            return (
              <div key={r.session.id} style={{ display:'flex', alignItems:'center', gap:14, padding:'12px 24px', borderBottom: i < Math.min(attRows.length, 24)-1 ? `1px solid ${DS.border}` : 'none' }}>
                <div style={{ width:96, flexShrink:0, fontSize:12.5, color:DS.sub, fontWeight:500 }}>{fmtDay(r.session.dateISO)}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:13, fontWeight:600, color:DS.text, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{r.session.name}</div>
                  <div style={{ fontSize:11.5, color:DS.faint }}>{r.session.group} · {window.attFmtClock ? window.attFmtClock(r.session.starts_at) : ''}</div>
                </div>
                {r.outcome === 'covered' && r.deliveredBy && (
                  <div style={{ fontSize:12, color:DS.muted, whiteSpace:'nowrap' }}>by {r.deliveredBy}</div>
                )}
                <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );

  // ── Tab 4 · Cover while away ──
  const tabCover = (
    <div style={gridCols}>
      <Card title="Cover while away" icon="teacher" accent={DS.warning} style={span2} actions={
        teacherClasses.length
          ? <Btn variant={coveredClasses.length ? 'secondary' : 'primary'} small icon="teacher" onClick={() => setCoverOpen(true)}>{coveredClasses.length ? 'Edit cover' : 'Arrange cover'}</Btn>
          : null
      }>
        {teacherClasses.length === 0 ? (
          <EmptyState icon="calendar" title="No classes to cover" message="This teacher isn't assigned to any classes yet." />
        ) : coveredClasses.length ? (
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:11, padding:'16px 24px' }}>
              <div style={{ width:38, height:38, borderRadius:9, background:DS.warningBg, color:DS.warning, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="teacher" size={18} /></div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13.5, fontWeight:700, color:DS.text }}>
                  {coverNames.length === 1
                    ? `${coverNames[0]} is covering ${teacher.name}`
                    : `${coverNames.length} teachers covering ${coveredClasses.length} of ${teacherClasses.length} classes`}
                </div>
                <div style={{ fontSize:12, color:DS.muted }}>{windowLabel}{coverReasons.length === 1 ? ` · ${coverReasons[0]}` : ''}</div>
              </div>
              <Badge variant={liveCover ? 'warning' : 'default'}>{liveCover ? 'Active now' : 'Scheduled'}</Badge>
            </div>
            {teacherClasses.map(c => {
              const ct = c.cover && store.teachers.find(t => t.id === c.cover.teacherId);
              return (
                <div key={c.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, padding:'11px 24px', borderTop:`1px solid ${DS.border}` }}>
                  <div style={{ fontSize:13, color:DS.text, minWidth:0 }}>{c.name} <span style={{ color:DS.muted }}>· {c.day} {c.time}</span></div>
                  {c.cover ? (
                    <div style={{ display:'flex', alignItems:'center', gap:7, flexShrink:0 }}>
                      <Avatar name={c.cover.teacher} size={20} color={ct && ct.color} />
                      <span style={{ fontSize:12.5, color:DS.sub }}>{c.cover.teacher}</span>
                      {coverActive(c) && <span style={{ fontSize:9, fontWeight:700, color:DS.warning, background:DS.warningBg, border:`1px solid ${DS.warningBorder}`, borderRadius:4, padding:'1px 4px', letterSpacing:0.3 }}>NOW</span>}
                    </div>
                  ) : <span style={{ fontSize:12, color:DS.faint, flexShrink:0 }}>No cover</span>}
                </div>
              );
            })}
            <div style={{ padding:'14px 24px', borderTop:`1px solid ${DS.border}` }}>
              <Btn variant="ghost" small icon="x" onClick={() => store.clearCoverForTeacher(teacher.name)}>Remove cover from all classes</Btn>
            </div>
          </div>
        ) : (
          <EmptyState icon="teacher" title="No cover arranged"
            message={`When ${teacher.name} is away, assign a stand-in per class — each of their ${teacherClasses.length} class${teacherClasses.length === 1 ? '' : 'es'} can have a different cover.`}
            action={<Btn variant="primary" small icon="teacher" onClick={() => setCoverOpen(true)}>Arrange cover</Btn>} />
        )}
      </Card>
    </div>
  );

  // ── Tab 5 · Holidays ──
  const tabHolidays = (
    <div style={gridCols}>
      <Card title="Booked Holidays" icon="calendar" accent={DS.info}>
        <div style={{ padding:'8px 0' }}>
          {holidays.length ? holidays.map((h, i) => (
            <div key={h.id} style={{ display:'flex', alignItems:'center', gap:12, padding:'14px 24px', borderBottom: i < holidays.length-1 ? `1px solid ${DS.border}` : 'none' }}>
              <div style={{ width:36, height:36, borderRadius:9, background:DS.infoBg, color:DS.info, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Icon name="calendar" size={17} /></div>
              <div style={{ flex:1 }}><div style={{ fontSize:13.5, fontWeight:600, color:DS.text }}>{h.reason || 'Holiday'}</div><div style={{ fontSize:12, color:DS.muted }}>{fmtDay(h.from)} → {fmtDay(h.to)}</div></div>
              <button onClick={() => store.removeHoliday(teacher.id, h.id)} style={{ background:'none', border:'none', cursor:'pointer', color:DS.faint, padding:4 }}><Icon name="x" size={16} /></button>
            </div>
          )) : <EmptyState icon="calendar" title="No holidays booked" message="Add a holiday to record time off." />}
        </div>
      </Card>
      <Card title="Book Holiday" icon="plus" accent={DS.accent}>
        <div style={{ padding:'18px 20px' }}>
          <Field label="From"><Input type="date" value={holiday.from} onChange={e => setHoliday(h => ({ ...h, from: e.target.value }))} icon="calendar" /></Field>
          <Field label="To"><Input type="date" value={holiday.to} onChange={e => setHoliday(h => ({ ...h, to: e.target.value }))} icon="calendar" /></Field>
          <Field label="Reason"><Input value={holiday.reason} onChange={e => setHoliday(h => ({ ...h, reason: e.target.value }))} placeholder="e.g. Annual leave" /></Field>
          <Btn variant="primary" icon="plus" onClick={() => { if (holiday.from && holiday.to) { store.addHoliday(teacher.id, holiday); setHoliday({ from:'', to:'', reason:'' }); } }}>Add Holiday</Btn>
        </div>
      </Card>
    </div>
  );

  // ── Tab 6 · Availability (decision #55) ──
  // Set by the teacher in Settings → Teaching; visible here and overridable by an
  // admin. Advisory: Create-a-class warns and the cover picker ranks by it — it
  // never blocks an assignment.
  const avail = teacherAvailability(store, teacher.id);
  const tabAvailability = (
    <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
      <Card title="Teaching availability" icon="calendar" accent={DS.accent}
        subtitle={avail ? `${avail.setBy === 'admin' ? 'Overridden by an admin' : `Set by ${teacher.name.split(' ')[0]}`} · updated ${avail.updatedAt ? new Date(avail.updatedAt).toLocaleDateString('en-GB', { day:'numeric', month:'short' }) : '—'}` : `${teacher.name.split(' ')[0]} hasn't set their availability yet — no warnings are shown for them.`}>
        <div style={{ padding:'14px 20px' }}>
          <AvailabilityEditor value={avail} onChange={v => store.setAvailability(teacher.id, v, 'admin')} />
        </div>
      </Card>
    </div>
  );

  const tabBody = { overview:tabOverview, classes:tabClasses, attendance:tabAttendance, cover:tabCover, holidays:tabHolidays, availability:tabAvailability };

  // View mode = fixed full-height shell: the hero and left aside stay put while
  // the right-hand tabs scroll on their own (mirrors the student profile).
  if (!editing) {
    return (
      <div style={{ ...pageFrame({ flush: true }), height:'calc(100vh - 52px)', display:'flex', flexDirection:'column', overflow:'hidden' }}>
        <div style={{ flexShrink:0, padding:`24px ${LAYOUT.gutter}px 0` }}>{header}</div>
        <div style={{ flex:1, display:'flex', gap:18, overflow:'hidden', minHeight:0, padding:`0 ${LAYOUT.gutter}px` }}>
          {aside}
          <main style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', overflow:'hidden' }}>
            <ProfileTabStrip tabs={TEACHER_PROFILE_TABS} active={tab} onChange={setTab} />
            <div style={{ flex:1, overflow:'auto', paddingTop:16, paddingRight:2, paddingBottom:24 }}>
              {tabBody[tab]}
            </div>
          </main>
        </div>
        <TeacherCoverModal open={coverOpen} onClose={() => setCoverOpen(false)} store={store} teacher={teacher} classes={teacherClasses}
          prefillWindow={coverWindow} prefillAssign={seedAssign} editing={coveredClasses.length > 0}
          onApply={map => store.setCoversForClasses(map)} onClear={() => store.clearCoverForTeacher(teacher.name)} />
      </div>
    );
  }

  // Edit mode — the focused scrolling form (mirrors the student profile edit mode).
  return (
    <div style={pageFrame({ narrow: true })}>
      {header}
      <Card title="Details" style={{ marginBottom:20 }}>
        <div style={{ padding:'20px 24px' }}>
          <div style={{ display:'grid', gridTemplateColumns:'120px 1fr 1fr', gap:'0 18px' }}>
            <Field label="Title"><Select value={form.title || 'Mr'} onChange={e => set('title', e.target.value)}>{TEACHER_TITLES.map(t => <option key={t}>{t}</option>)}</Select></Field>
            <Field label="First Name"><Input value={form.firstName || ''} onChange={e => set('firstName', e.target.value)} /></Field>
            <Field label="Last Name"><Input value={form.lastName || ''} onChange={e => set('lastName', e.target.value)} /></Field>
            <Field label="Email" style={{ gridColumn:'1 / 3' }}><Input value={form.email || ''} onChange={e => set('email', e.target.value)} icon="mail" /></Field>
            <Field label="Phone"><Input value={form.phone || ''} onChange={e => set('phone', e.target.value)} icon="phone" /></Field>
            <Field label="Address" style={{ gridColumn:'1 / -1' }}><Input value={form.address || ''} onChange={e => set('address', e.target.value)} icon="pin" /></Field>
            <Field label="Qualifications" style={{ gridColumn:'1 / -1' }}><Input value={form.qualifications || ''} onChange={e => set('qualifications', e.target.value)} icon="graduation" /></Field>
            <div style={{ gridColumn:'1 / -1' }}>
              <Field label="Subjects">
                <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
                  {SUBJECT_OPTIONS.map(sub => { const on = form.subjects.includes(sub); return (
                    <button key={sub} onClick={() => toggle('subjects', sub)} style={{ padding:'6px 12px', borderRadius:18, cursor:'pointer', fontSize:12.5, border:`1px solid ${on ? DS.accentBorder : DS.border}`, background: on ? DS.accentLight : DS.bg, color: on ? DS.accent : DS.sub }}>{sub}</button>
                  ); })}
                </div>
              </Field>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};

// ─── Admin Teachers Page ────────────────────────────────────────────────────────
const STATUS_META = {
  active:  { label:'Active',  variant:'success' },
  invited: { label:'Invited', variant:'warning' },
  paused:  { label:'Paused',  variant:'default' },
};

const AdminTeachersPage = () => {
  const store = useAdminStore();
  const [search, setSearch] = React.useState('');
  const [sort, setSort] = React.useState('name');

  const teachers = store.teachers;
  // Σ of each teacher's roster sizes = ENROLMENTS, not distinct students (a student
  // taught by 3 teachers counts 3×). Labelled "enrolments" (§2) — the distinct
  // headcount lives on the Students page (centreMetrics.getActiveStudentCount).
  const totalEnrolments = teachers.reduce((s, t) => s + (t.students || 0), 0);
  const totalClasses  = teachers.reduce((s, t) => s + (t.classes || 0), 0);
  const activeT = teachers.filter(t => t.status === 'active');
  const invitedT = teachers.filter(t => t.status !== 'active').length;

  // Staff attendance is DERIVED from the class register (see teacherAttendanceMap) —
  // there is no separate teacher register to keep in step, and no admin ticking a
  // second box each morning. One record of who taught what.
  const attMap = useTeacherAttendance(store);
  const withEvidence = activeT.filter(t => (attMap[t.id] || {}).evidence > 0);
  const taken = withEvidence.reduce((s, t) => s + attMap[t.id].taught, 0);
  const evidence = withEvidence.reduce((s, t) => s + attMap[t.id].evidence, 0);
  const centreRate = evidence ? Math.round((taken / evidence) * 100) : null;
  const coveredTotal = activeT.reduce((s, t) => s + ((attMap[t.id] || {}).covered || 0), 0);
  const missingTotal = activeT.reduce((s, t) => s + ((attMap[t.id] || {}).noRecord || 0), 0);

  const filtered = teachers
    .filter(t => {
      const q = search.toLowerCase();
      return t.name.toLowerCase().includes(q) || teacherSubjects(t).join(' ').toLowerCase().includes(q) || (t.email || '').toLowerCase().includes(q);
    })
    .sort((a, b) => sort === 'attendance'
      ? ((attMap[b.id] || {}).pct || -1) - ((attMap[a.id] || {}).pct || -1)
      : a.name.localeCompare(b.name));

  return (
    <div style={pageFrame()}>
      <PageHeader
        title="Teachers"
        subtitle={`${activeT.length} active teachers · ${totalEnrolments} enrolments across ${totalClasses} classes`}
        actions={[<Btn key="add" variant="primary" icon="plus" small onClick={() => adminNav('teachers_add')}>Add Teacher</Btn>]}
      />

      <StatBand style={{ marginBottom: 22 }} stats={[
        { label: 'Teachers', value: activeT.length, sub: invitedT ? `${invitedT} invited, not yet active` : 'all active' },
        { label: 'Sessions taught', value: centreRate == null ? '—' : `${centreRate}%`,
          sub: `${taken} of ${evidence} on record`, tone: centreRate != null && centreRate < 90 ? DS.warning : undefined,
          hint: `Of the sessions with a register in the last ${TEACHER_ATT_WINDOW} days, the share the rostered teacher took themselves.` },
        { label: 'Covered', value: coveredTotal, sub: `delivered by a colleague`,
          hint: 'Sessions a register shows were taken by someone other than the rostered teacher.' },
        // A staff-record figure over the full window — distinct from the live queue on
        // the Attendance screen, so it says which period it covers.
        { label: 'Missing registers', value: missingTotal, sub: missingTotal ? `in the last ${TEACHER_ATT_WINDOW} days` : 'nothing outstanding',
          tone: missingTotal ? DS.danger : DS.success,
          onClick: () => window.__navigate && window.__navigate('admin', 'attendance'),
          hint: 'Past sessions with no register at all — open Attendance to chase them.' },
        { label: 'Enrolments', value: totalEnrolments, sub: `across ${totalClasses} classes` },
      ]} />

      {/* Toolbar */}
      <div style={{ display:'flex', gap:12, marginBottom:20, alignItems:'center' }}>
        <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search teachers or subjects…" />
        <Segmented value={sort} onChange={setSort} options={[{ id:'name', label:'Name' }, { id:'attendance', label:'Sessions taught' }]} />
      </div>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState icon="users" title="No teachers found" message={search ? `No teachers match “${search}”.` : 'Add your first teacher to get started.'} action={!search && <Btn variant="primary" icon="plus" onClick={() => adminNav('teachers_add')}>Add Teacher</Btn>} />
        ) : (
          <Table
            cols={['Teacher','Subjects','Students','Classes','Sessions taught','Registers']}
            rows={filtered.map(t => {
              const subs = teacherSubjects(t);
              const rec = attMap[t.id] || {};
              return {
                onClick: () => adminNav('teacher_profile', t.id),
                cells: [
                  <div>
                    <div style={{ fontSize:13.5, fontWeight:600, color:DS.text }}>{t.name}</div>
                    <div style={{ fontSize:11.5, color:DS.faint, display:'flex', alignItems:'center', gap:4, marginTop:2 }}><Icon name="mail" size={11} />{t.email}</div>
                  </div>,
                  <div style={{ display:'flex', flexWrap:'wrap', gap:4 }}>
                    {subs.slice(0,2).map(s => <span key={s} style={{ fontSize:11, padding:'2px 8px', background:DS.surface, border:`1px solid ${DS.border}`, borderRadius:14, color:DS.sub }}>{s}</span>)}
                    {subs.length > 2 && <span style={{ fontSize:11, color:DS.faint }}>+{subs.length-2}</span>}
                  </div>,
                  <span style={{ fontSize:14, fontWeight:700, color:DS.text }}>{t.students || 0}</span>,
                  <span style={{ fontSize:14, fontWeight:700, color:DS.text }}>{t.classes || 0}</span>,
                  // The rate carries its own explanation on hover — a staffing figure
                  // should never be an unexplained number next to someone's name.
                  <span title={teacherAttHint(rec)} style={{ display:'inline-flex', alignItems:'center', gap:8 }}>
                    <div style={{ width:56, height:6, background:DS.surface, borderRadius:3, overflow:'hidden' }}>
                      <div style={{ width:`${rec.pct || 0}%`, height:'100%', background:teacherAttTone(rec) }} />
                    </div>
                    <span style={{ fontSize:12.5, fontWeight:600, color:teacherAttTone(rec), fontVariantNumeric:'tabular-nums' }}>{teacherAttPct(rec)}</span>
                  </span>,
                  rec.noRecord
                    ? <span title="Past sessions on this teacher's classes with no register submitted"><StatusPill tone="danger">{rec.noRecord} missing</StatusPill></span>
                    : rec.evidence
                      ? <StatusPill tone="success">Up to date</StatusPill>
                      : <span style={{ fontSize:12.5, color:DS.faint }}>No sessions yet</span>,
                ],
              };
            })}
          />
        )}
      </Card>
    </div>
  );
};

// ─── Admin Invoices Page ────────────────────────────────────────────────────────
// The full Invoices module (ledger + workflow: derived status, payment schedules,
// detail drawer, reminders, CSV reconciliation, analytics) lives in its own file,
// Invoices.jsx, which defines `AdminInvoicesPage` and is loaded after this file in
// index.html. The router below renders it for the `invoices` route.

// ─── Admin Schedule Page ────────────────────────────────────────────────────────
// Parse the start time out of a class's `time` field ("09:00–10:30" → "09:00").
const startTimeOf = time => (time || '').split(/[–-]/)[0].trim();
const timeMins = t => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };

// Centre-wide weekly timetable, derived entirely from the classes the admin has
// created and assigned a teacher to (store.classes is the single source of truth).
// Same data the teacher sees on their Timetable page — this is the whole-centre view.
// Resolve the calendar date of a weekday within the week of the attendance
// reference "now", so a click on the weekly grid opens that class's actual
// occurrence (the session) and lines up with the seeded register/plan data.
const scheduleWeekDate = (dayName) => {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const idx = days.indexOf(dayName);
  const iso = (d) => (window.attIso ? window.attIso(d) : d.toISOString().slice(0, 10));
  if (idx < 0) return iso(new Date());
  const base = new Date(window.getNow ? window.getNow() : Date.now());
  const jsDow = base.getDay();                       // 0 = Sun … 6 = Sat
  const monday = new Date(base);
  monday.setDate(base.getDate() + (jsDow === 0 ? -6 : 1 - jsDow));
  const target = new Date(monday);
  target.setDate(monday.getDate() + idx);
  return iso(target);
};

const AdminSchedulePage = () => {
  const store = useAdminStore();
  const [teacherFilter, setTeacherFilter] = React.useState('all');
  // A single session (one class occurrence at a date) opens in the right-hand
  // session drawer over the grid — never a page of its own. Another page can still
  // deep-link straight into one via adminParam { session:{classId,date} }.
  const [session, setSession] = React.useState(() => {
    const p = adminParam();
    if (p && typeof p === 'object' && p.session) {
      window.__adminParam = null;
      return p.session;
    }
    return null;
  });
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const classes = store.classes.filter(c =>
    c.status !== 'paused' && (teacherFilter === 'all' || c.teacher === teacherFilter));

  // Rows = the actual distinct start times in use, so every class lands in an exact
  // cell (no snapping). Derived from the visible classes and sorted chronologically.
  const slots = [...new Set(classes.map(c => startTimeOf(c.time)).filter(Boolean))]
    .sort((a, b) => timeMins(a) - timeMins(b));

  // grid cells keyed `${day}|${start}` → array of classes (a slot can hold more than one)
  const grid = {};
  classes.forEach(c => {
    const start = startTimeOf(c.time);
    if (!start || !days.includes(c.day)) return;
    (grid[`${c.day}|${start}`] = grid[`${c.day}|${start}`] || []).push(c);
  });

  // distinct teachers who actually have classes, for the filter
  const teachers = [...new Set(store.classes.map(c => c.teacher).filter(Boolean))].sort();

  return (
    <div style={pageFrame()}>
      <PageHeader title="Schedule" subtitle="Centre-wide weekly timetable — built from your classes" actions={[
        <Btn key="exp" variant="secondary" icon="download" small>Export</Btn>,
        <Btn key="new" variant="primary"   icon="plus"     small onClick={() => adminNav('classes_add')}>Add Session</Btn>,
      ]} />

      {/* How the schedule is built */}
      <div style={{ display:'flex', gap:12, alignItems:'flex-start', padding:'14px 16px', marginBottom:20, background:DS.accentLight, border:`1px solid ${DS.accentBorder}`, borderRadius:10 }}>
        <Icon name="calendar" size={18} color={DS.accent} />
        <div style={{ fontSize:13, color:DS.sub, lineHeight:1.5 }}>
          <strong style={{ color:DS.text }}>Admin creates each class and assigns a teacher, day, time and room.</strong> Those assigned
          classes <em>are</em> this timetable — there's nothing to schedule separately. Each teacher sees their own slice on their
          Timetable page and takes the register for every session here. Add or change a session by creating / editing the class.
        </div>
      </div>

      {/* Teacher filter */}
      <div style={{ display:'flex', gap:8, marginBottom:18, flexWrap:'wrap', alignItems:'center' }}>
        <span style={{ fontSize:12, color:DS.muted, marginRight:2 }}>Teacher:</span>
        {['all', ...teachers].map(t => (
          <button key={t} onClick={() => setTeacherFilter(t)} style={{
            padding:'6px 13px', borderRadius:18, cursor:'pointer', fontSize:12.5,
            border:`1px solid ${teacherFilter===t ? DS.accentBorder : DS.border}`,
            background: teacherFilter===t ? DS.accentLight : DS.bg,
            color: teacherFilter===t ? DS.accent : DS.muted,
            fontWeight: teacherFilter===t ? 600 : 400,
          }}>{t === 'all' ? 'All teachers' : t}</button>
        ))}
      </div>

      <Card>
        {/* Header row */}
        <div style={{ display:'grid', gridTemplateColumns:'80px repeat(7,1fr)', borderBottom:`1px solid ${DS.border}`, background:DS.surface }}>
          <div style={{ padding:'12px 14px', fontSize:12, fontWeight:600, color:DS.muted }}>Time</div>
          {days.map(d => (
            <div key={d} style={{ padding:'12px 14px', fontSize:13, fontWeight:600, color:DS.text, borderLeft:`1px solid ${DS.border}` }}>{d}</div>
          ))}
        </div>

        {/* Time-slot rows */}
        {slots.length === 0 && (
          <div style={{ padding:'40px 0' }}>
            <EmptyState icon="calendar" title="No sessions to show" message={teacherFilter==='all' ? 'Create a class to start building the timetable.' : `${teacherFilter} has no active classes.`} />
          </div>
        )}
        {slots.map((time, ri) => (
          <div key={time} style={{
            display:'grid', gridTemplateColumns:'80px repeat(7,1fr)',
            borderBottom: ri < slots.length-1 ? `1px solid ${DS.border}` : 'none',
          }}>
            <div style={{ padding:'10px 14px', fontSize:12, color:DS.muted, fontVariantNumeric:'tabular-nums' }}>{time}</div>
            {days.map(day => {
              const cells = grid[`${day}|${time}`] || [];
              return (
                <div key={day} style={{ padding:6, borderLeft:`1px solid ${DS.border}`, display:'flex', flexDirection:'column', gap:4 }}>
                  {/* Compact cards: a coloured left bar + name on top, teacher / room / group on one
                      meta line. Kept thin on purpose so many concurrent classes can stack in one slot. */}
                  {cells.map(c => {
                    const color = subjectColor(c.name);
                    // Show whoever actually teaches today — the cover if its window is live.
                    const cv = coverActive(c);
                    const shownTeacher = cv ? cv.teacher : c.teacher;
                    const teacher = store.teachers.find(t => t.name === shownTeacher);
                    return (
                      <button key={c.id} onClick={() => setSession({ classId: c.id, date: scheduleWeekDate(c.day) })} title={`${c.name} · ${c.group} · ${shownTeacher}${cv ? ` (covering ${c.teacher})` : ''} · ${c.room || 'No room'} — open session`} style={{
                        textAlign:'left', background:color+'12', border:`1px solid ${color}44`,
                        borderLeft:`3px solid ${color}`, borderRadius:6,
                        padding:'5px 8px', cursor:'pointer', width:'100%',
                        display:'flex', flexDirection:'column', gap:2, minWidth:0,
                      }}>
                        <div style={{ fontSize:11.5, fontWeight:600, color, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                          {c.name.replace(/^(GCSE|A-Level)\s/, '')}
                        </div>
                        <div style={{ display:'flex', alignItems:'center', gap:5, fontSize:10.5, color:DS.muted, whiteSpace:'nowrap', overflow:'hidden' }}>
                          <Avatar name={shownTeacher} size={13} color={teacher && teacher.color} />
                          <span style={{ overflow:'hidden', textOverflow:'ellipsis' }}>{shownTeacher}</span>
                          {cv && <span style={{ flexShrink:0, fontSize:9, fontWeight:700, color:DS.warning, background:DS.warningBg, border:`1px solid ${DS.warningBorder}`, borderRadius:4, padding:'0 4px', letterSpacing:0.3 }}>COVER</span>}
                          <span style={{ color:DS.faint }}>·</span>
                          <span style={{ color:DS.faint, flexShrink:0 }}>{c.group.replace(/\s*–.*$/, '')}</span>
                          {c.room && <><span style={{ color:DS.faint }}>·</span><span style={{ color:DS.faint, flexShrink:0 }}>{c.room}</span></>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ))}
      </Card>

      <div style={{ fontSize:12, color:DS.faint, marginTop:12 }}>
        Showing {classes.length} session{classes.length===1?'':'s'}{teacherFilter!=='all' ? ` for ${teacherFilter}` : ' across all teachers'} · paused classes hidden.
      </div>

      {session && window.SessionDrawer && (
        <window.SessionDrawer classId={session.classId} date={session.date} role="admin" onClose={() => setSession(null)} />
      )}
    </div>
  );
};

// ─── Router ─────────────────────────────────────────────────────────────────────
const AdminPages = ({ page, section }) => {
  if (page === 'students')        return <AdminStudentsPage />;
  if (page === 'students_add')    return <EnrolStudentPage />;
  if (page === 'student_profile') return <StudentProfilePage />;
  if (page === 'reports')         return <AdminReportsPage />;
  if (page === 'classes')         return <AdminClassesPage section={section} />;
  // Subjects is its own nav item (Academic › Subjects) but the same page in its
  // subjects view — no fork, just the section pinned.
  if (page === 'subjects')        return <AdminClassesPage section="subjects" />;
  if (page === 'classes_add')     return <AddClassPage />;
  if (page === 'class_detail')    return <ClassDetailPage />;
  if (page === 'subject_detail')  return <SubjectDetailPage />;
  if (page === 'teachers')        return <AdminTeachersPage />;
  // Staff › Roles & access (Team.jsx, loaded after this file; exposes AdminTeamPage on window).
  if (page === 'team')            return window.AdminTeamPage ? <window.AdminTeamPage /> : null;
  if (page === 'teachers_add')    return <AddTeacherPage />;
  if (page === 'teacher_profile') return <TeacherProfilePage />;
  if (page === 'invoices')        return <AdminInvoicesPage />;
  if (page === 'schedule')        return <AdminSchedulePage />;
  // Centre-wide Attendance (AttendanceAdmin.jsx, loaded after this file; exposes AdminAttendancePage on window).
  if (page === 'attendance')      return window.AdminAttendancePage ? <window.AdminAttendancePage /> : null;
  // Staff › Timesheets (Timesheets.jsx, loaded after this file; exposes AdminTimesheetsPage on window).
  if (page === 'timesheets')      return window.AdminTimesheetsPage ? <window.AdminTimesheetsPage section={section} /> : null;
  // Per-teacher drill-in from the timesheets overview (teacher id stashed on adminParam).
  if (page === 'timesheet_detail') return window.AdminTimesheetDetailPage ? <window.AdminTimesheetDetailPage /> : null;
  return null;
};

// teacherAttendanceMap is exported so other surfaces (and tests) can ask the same
// question the Teachers page asks, rather than re-deriving staff attendance.
Object.assign(window, { AdminPages, teacherAttendanceMap, TEACHER_ATT_WINDOW, AvailabilityEditor, availabilityIssue, teachingClash, teacherAvailability });
