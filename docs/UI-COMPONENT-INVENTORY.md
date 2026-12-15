# Klasio UI component inventory

Taken from the prototype (`tutorSystem`, 9 Dec 2026) to plan `packages/ui` and `apps/web` in the monorepo. References are `file:line` in the prototype, which stays the behavioural spec. Placement follows monorepo CLAUDE.md §13:

- **Primitives** (presentation only, props in, events out) → `packages/ui/src/`
- **Composites** used by two or more features → `apps/web/src/components/`
- **Everything else** → `apps/web/src/features/<domain>/components/`; pages become thin routes in `app/routes/`

★ marks the core set to build first. Every screen uses these.

§1–§5 list the components. §6 is the checklist for building one. §7 covers how to view, test and sequence them. §8 records the tooling decisions.

## Summary

- The prototype defines about **556 components**: about 50 primitives in `shared.jsx`, about 80 page-level components, and about 425 feature pieces.
- Feature files re-implement many primitives locally: six Toggles, about 20 pill/badge variants, seven drawers and three toast systems. Merged, production needs about **40 primitives** and **15 composites**.
- **Nothing ports as-is.** Almost every prototype style is inline `style={{}}` with hex values from `DS`, and the accent is indigo. Production is CSS Modules on tokens with a teal accent and no inline styles (§7). Hover states are JS `useState` in the prototype; they become CSS.
- **Overlays miss the §7 accessibility floor.** `Modal` closes on Esc but has no dialog role, labelling or focus trap. `RowActionsMenu` has no focus management. The shared `Toggle` is a bare `<span>` that callers wrap in their own click handler.
- **The prototype has no loading, error, skeleton or tooltip states**, because localStorage reads are synchronous. With TanStack Query, every data component needs them.

---

## 1. Foundations (before any component)

| Production | Prototype source | Notes |
|---|---|---|
| `styles/tokens.css` | `DS` shared.jsx:35 · `STATUS_TONES` :207 · role colours in `NAV_CONFIG` :515 · `LAYOUT` :16 · `HERO_TXT` :1363 | Accent becomes teal `#0F9D7F` with a 50–900 ramp. Status tones become bg/fg token pairs. Add the spacing scale, radii, shadows and font stacks |
| `styles/global.css` | none: styles are inline | Reset, base type, focus-visible ring, selection colour |
| Fonts | — | `@fontsource-variable`; the mono font is for figures |
| `setAccent(hex)` | `window.__setAccent`, `shadeColor` | Rewrites `--accent-*` at runtime. Never cache a resolved colour in JS |
| `Icon` | `PATHS` :77 (67 outline icons) + `Icon` :151 · duplicates `Ico` (Homework), `ResTypeGlyph` (Resources) | Wraps `lucide-react` (D7). Typed `name` union mapping our names to Lucide icons; nothing imports Lucide directly. The default changes from 16px / 1.5 stroke to 18px / 1.75 (§7). `aria-hidden` unless given a `label` |
| `Logo` | `KlasioMark`, `KlasioLogo` :168 | |
| `PageFrame` | `LAYOUT`, `pageFrame()`, `Page` :1161 | Max 1600, narrow 900, gutter 32 |

---

## 2. Primitives: `packages/ui/src/`

"Uses" counts JSX call sites in the prototype; it sets build priority.

### Actions

| Component | Replaces | Uses | States its stories must show | Fix compared with the prototype |
|---|---|---|---|---|
| ★ Button | `Btn` :1270 · Homework `Btn` (adds `type`) · `HeroSolidBtn`/`HeroGhostBtn` :1381 · `LinkBtn` (Solo) · `RoundIconBtn` (Comms) · `AuthLink` (Auth) | 559 | primary, secondary, ghost, danger, link, on-dark; sm/md; leading icon; icon-only; disabled; loading | CSS hover. `type="button"` by default. Icon-only requires `aria-label`. Add `loading` |
| CopyField | `CopyChip`, `CopyField` Onboarding.jsx:366 | — | idle, copied | Announce "Copied" in a live region |

### Form controls

| Component | Replaces | Uses | States | Fix |
|---|---|---|---|---|
| ★ Field | `Field` :2066 · Homework `Label` | 320 | label, hint, required, error | Wire `htmlFor` and `aria-describedby` with `useId` |
| ★ Input | `Input` :2089 · Homework `Input` (prefix/suffix) | 236 | plain, icon, prefix/suffix, invalid, disabled | |
| SearchInput | `SearchInput` :2211 · `HwSearch` | 21 | empty, filled with clear button | |
| ★ Textarea | `Textarea` :2110 | 28 | | |
| ★ Select | `Select` :2122 | 113 | | Native `<select>`, styled |
| Combobox | `Combobox` :2618 · `DimensionSelect` AdminPages.jsx:1526 (inline add-new) | 2 | closed, open, filtered, no results, create-new | Add Esc. `onCreate` covers add-new |
| Checkbox | `Checkbox` :1506 · `CheckDot` (Comms) | 5 | off, on, indeterminate (select-all), disabled | |
| RadioGroup | 5 native radios · `ResVisOption` Resources.jsx:691 and `SignInMethodPicker` Onboarding.jsx:1440 (card style) | 5 | list; card variant | |
| ★ Switch | `Toggle` :2321 (bare span) · `Toggle` Settings.jsx:88 · Homework `Toggle` · `AdminToggle` (Reports) · `ClassToggle` (TeacherPages) · `Switch` ×2 (SuperAdmin) | 7+ | on, off, disabled | Six copies become one. `role="switch"`, keyboard-operable |
| SettingRow | `SettingRow` Settings.jsx:110 + Homework · `ToggleRow` (Reports) | — | with switch, with another control, locked | |
| SegmentedControl | `Segmented` :2146 · `AuthToggle` · `ResViewToggle`, `HwViewToggle`, `TcViewToggle` · `TogglePill` (Comms) | 42 | text, icon-only, full width | Radiogroup semantics, arrow keys |
| DateField / DatePicker / TimeField | 27 `type="date"`, 8 `time`, 4 `datetime-local` | 39 | empty, filled, invalid, min/max range, calendar open | React Aria, locale fixed to en-GB (D5). `datetime-local` becomes a DatePicker paired with a TimeField |
| FileDropzone | 7 file inputs (PDF import, resource upload, CSV import and reconciliation) · drag-drop in Homework | 7 | idle, drag-over, uploading, error, over quota | Runs the storage upload guard |

### Display

| Component | Replaces | Uses | States | Fix |
|---|---|---|---|---|
| ★ StatusPill | `StatusPill` :242 + `Badge` :181 · Homework `Pill`/`StatusBadge`/`HwStatusPill` · `InvStatusBadge` · `TsStatusBadge`, `TsTypePill` · `SAStatusPill`, `SAPlanPill`, `SARolePill` · `RowStatusPill`, `AccountStatusBadge` · `StuSessionPill` · `TermStatusPill` · `StgCatBadge` · `ScorePill` · `RoleChip` | 212+ | every tone, with and without dot | Takes a typed `tone`. The free-text `STATUS_TONE_MAP` guesser goes; each domain maps its enum to a tone in a typed record in `packages/shared/src/constants/` |
| Tag / FilterChip | `Chip`, `NotifChip` (Comms) · `HubFilterChip` (Tracking) · `ResMetaPill`, `ResVisTag` · `RptTag` · `TsCoverTag`, `TsPayChip` · `GradeChip` studentData.jsx:477 | — | static, icon, selectable, removable | |
| ★ Avatar + AvatarGroup | `Avatar` :263 · Homework `Avatar` · `ChatAvatar` · `AvatarStack` Communications.jsx:1285 | 62 | initials, image, sizes, group with +N | Colour from a token palette, not hex |
| ★ Card | `Card` :1319 · Homework `Card` (hoverable/onClick) · `RailCard` · `Pad` (Solo) | 319 | plain; header with title, subtitle, icon, actions; interactive | An interactive card is a real `<button>` or `<a>` |
| StatBand + Stat | `StatBand` :438 (band/compact/plain) · `SAStatBand`, `SALeadStat`, `SAStatTabs`, `SAStatCell` · `HeroStatBand` · Homework `StatStrip` · `Stat`, `StgStat`, `ClassStat`, `ClassStatCell`, `PlanStat`, `SafeStat` · `InvAnalyticsStrip` | 14+ | each variant; with delta; with sparkline; loading | Shows values only. The UI never computes metrics (§8) |
| ProgressBar | `Meter` (Solo) · `InvProgress` · `SeatMeter` Onboarding.jsx:380 · `StgBar`/`StgStackBar` Storage.jsx:261 · `RatingBar` (AdminPages) | — | 0, 50, 100, over limit; stacked segments | `role="progressbar"` or `<meter>` |
| ProgressRing | `GaugeRing` AdminPages.jsx:808 · `Ring` (Homework) | — | | |
| Divider | `Divider` :2251 | 10 | | |
| SectionLabel | `SectionLabel` (Invoices) · `SASectionLabel` · `ResSectionLabel`, `ResRailLabel` · `Eyebrow` · `SectionTitle` (Reports) | — | | One eyebrow style. `Mono` (Onboarding) becomes the mono font token, not a component |
| Banner | `Banner` Solo.jsx:74 · `Note` (Solo). Basis for `OverdueBanner` and the support-session and read-only banners | — | each tone; with action; dismissible | |

### Feedback (new or unified)

| Component | Replaces | States | Notes |
|---|---|---|---|
| ★ Toast | `ToastProvider` Homework.jsx:1214 · `InvToast` Invoices.jsx:1159 · `SAFlash` SuperAdmin.jsx:942 | success, error, with action | `aria-live`. Reports every mutation result |
| ★ Spinner / Skeleton | **none** | | New. Every query has a loading state |
| ErrorState | **none** | | New. Query error with retry; route error-boundary fallback |
| Tooltip | **none** (the prototype uses 736 `title=` attributes) | | New. Required for icon-only buttons |

### Overlays

| Component | Replaces | Uses | States | Fix |
|---|---|---|---|---|
| ★ Dialog | `Modal` :2000, the base of about 30 feature modals | 51 in 18 files | sizes, footer, long scrolling body, open | Add `role="dialog"`, title labelling, focus trap and return, scroll lock. The prototype has Esc only |
| ConfirmDialog | `SAConfirm` SuperAdmin.jsx:1525 · `DeleteAssignmentModal` (Homework) · guarded deletes (Storage) | — | default, destructive, type-to-confirm | |
| Drawer | `SlideOver` :2442 · `InvDrawer` · `CentreDrawerShell` + `DrawerSection` (Centres) · `ResWhereUsedDrawer` · `RegisterDrawer` (Solo) | 8+ | widths, sections, footer, open | Same accessibility as Dialog |
| Popover | `Popover` :2388 · `ColumnPopover` (Tracking) | 4 | | |
| DropdownMenu | `RowActionsMenu` :1773 · `HeaderUserMenu` index.html:310 · the menu in `CentreSwitcher` | 8+ | items, destructive item, disabled item, open | `role="menu"`, arrow keys, focus return |

### Navigation

| Component | Replaces | Notes |
|---|---|---|
| Tabs | `TabNav`/`TabBtn` :2201 · `ProfileTabStrip` AdminPages.jsx:860 · `ClassTabBar` TeacherPages.jsx:243 · `SegTabs` (Homework) · `SAStatTabs` | `role="tablist"`, arrow keys |
| Stepper | `StepTabs` + `FlowHeader` AdminPages.jsx:224 · steps in `OnboardAccountWizard` and `SetupShell` | current, done, upcoming |
| Pagination | `TablePagination`/`PagerBtn` :1528 · `Pager` Reports.jsx:1716 | first, middle and last page |
| Breadcrumbs + BackLink | `Crumb` index.html:434 · `BackLink` :1245 (22 uses) | Driven by `buildCrumbs` |

### Data

| Component | Replaces | Uses | States | Fix |
|---|---|---|---|---|
| ★ Table | `Table` :1605 (sort, pagination, numeric alignment, selection, placeholders) · `TBodyRow`, `SortChevron` · feature lists built from div rows: `InvoiceRow`, `CentreRow`, `ReportTable`, `TeacherTable`, `ProgressStudentTable`, … | 21 in 6 files | sorted, selectable, empty, loading, one page and many pages, long cell text | Semantic `<table>` with `aria-sort`. Numbers in the mono font |
| ListRow | `HoverRow` :1424 | 22 | | A clickable row is a `<button>` or `<a>`, not a `div` with `onClick` |
| MonthCalendar | `MonthCalendar` :2504 · `MiniMonthCalendar` + `CalDay` AdminDashboard.jsx:181 | 3+ | full, mini, with events, today | |

### Charts

| Component | Replaces | States | Notes |
|---|---|---|---|
| Sparkline · LineChart · BarChart · HBarList · Donut · ChartLegend · ChartCard | `Sparkline` :1887, `LineChart` :1913, `BarChart` :1960, `ChartTooltip` (Recharts) · Homework `LineChart`, `Donut`, `BarList`, `ChartCard` · `SADonut`, `SAHBar` · `ChartLegend` AdminPages.jsx:846 · `TrendCard` · `ProgressGradeDistribution` | no data, one point, many series | Library deferred (D9; the prototype uses Recharts). Whatever draws them, these wrappers are the only chart API features use. Colours come from tokens, never resolved hex. `SARegionMap` is owner-console only, so it stays a feature component |

---

## 3. Composites: `apps/web/src/components/`

| Composite | Prototype source | Used by |
|---|---|---|
| AppShell: `Sidebar`, `TopBar`, `HeaderUserMenu`, `CentreSwitcher` | shared.jsx:810, index.html:454, index.html:310, shared.jsx:669 | Every role. Rendered from `NAV_CONFIG`; collapsible with flyouts; dropdown sections for `<parent>:<section>` ids |
| ★ `PageHeader` | shared.jsx:1167 (42 uses) | Every page |
| ★ `EmptyState` | shared.jsx:2232 (86 uses) · `HwEmpty` | Every list. States: with and without action, compact |
| `AccountLocked` + owner-only page shell | index.html:565–578 | Centres, Billing, Storage |
| Dashboard hero: `HeroSurface`, `HeroStatBand`, `HeroAlertChip` | shared.jsx:1363–1424, AdminDashboard.jsx:50–80 | Admin, teacher and student dashboards |
| `CustomiseModal` | shared.jsx:2280 | Admin and teacher dashboards |
| `SessionDrawer` | Resources.jsx:1882 | Teacher timetable, admin schedule, dashboards |
| `AttachResourcesPanel` | Resources.jsx:1044 | Sessions, homework, lessons |
| Class cover: `ClassCover`, `CoverArt`, `CoverPicker`, `ClassBackgroundDialog` | classCovers.jsx:439–710. **Already TSX with tests in `class-covers-kit/`**, so port that rather than the JSX | Class cards, class hero, class settings |
| `UpcomingReports` | Reports.jsx:1940 | Teacher and admin Reports |
| `SetupChecklist` | Centres.jsx:306 | Admin dashboard, Centres |
| `TimesheetCapture` | Timesheets.jsx:595 | Register flow, Timesheets |
| `RaiseConcernButton` + `RecordConcernModal` | Communications.jsx:2016, :1827 | Any staff surface (raising a concern is a whole-staff action) |
| `NotificationBell` | Communications.jsx:2480 | Top bar |
| `SetupShell` | Onboarding.jsx:1412 | Login, signup, claim pages |
| Support-session and read-only banners | `SAImpersonationBanner` SuperAdmin.jsx:3123 · `SAReadOnlyBanner` :3156 | App shell during a support session or maintenance |
| `GradeChip` | studentData.jsx:477 | Student and teacher progress |

---

## 4. Feature components: `apps/web/src/features/<domain>/components/`

The checklist for each slice. Anything ending in `Page` becomes a thin route. Build these as their slice arrives, not up front.

- **auth** (Auth.jsx): `LoginPage`, `SignupPage`, `StaffLogin`, `StudentLogin`. `AuthToggle` becomes SegmentedControl.
- **onboarding** (Onboarding.jsx): `CentreSetupPage`, `InviteTeachersPage`, `BulkImportPage`, `AddSingleStudentPage`, `ClaimSlipsPage` (print), `ClassRosterPage`, `PeopleInvitesPage`, `ManagePersonModal`, `ClaimPage`, `TeacherClaim`, `StudentClaim`, `ParentClaim` (consent on the claim page only; there is no parent login), `ClaimDone`, `SignInMethodPicker`.
- **dashboard** (AdminDashboard, TeacherDashboard, StudentDashboard): `ScheduleList`, `ScheduleBoard`, `SessionBoardCard`, `AdminSessionRow`, `TrendCard`, `SeeAll`, `StudentUpNext`, `StudentOverview`, `StudentOverviewRail`.
- **students** (AdminPages, TeacherPages): `AdminStudentsPage`, `EnrolStudentPage`, `AcademicStep`, `StudentProfilePage`, `StudentAnalyticsView` (uses `GaugeRing`, `RatingBar`, `StarRow`, `ChartLegend`), `TeacherStudentsPage`.
- **classes** (AdminPages, TeacherPages, ClassRequests): `AdminClassesPage`, `AddClassPage` (3 steps), `ClassFormModal`, `ClassDetailPage`, `CoverModal`/`TeacherCoverModal` (cover teacher), `TeacherClassesPage`, `TeacherClassCard`, `ClassDetailShell` + tabs (`ClassStreamTab`, `ClassStudentsTab`, `ClassHomeworkTab`, `ClassPlannerTab`, `ClassAttendanceTab`, `ClassProgressTab`, `ClassSettingsTab`), `RequestClassModal`, `MyClassRequests`, `ClassRequestsQueue`.
- **subjects** (AdminPages): `SubjectsPage`, `SubjectCard`, `SubjectDetailPage`, `SubjectFormModal`.
- **staff** (AdminPages, Team): `AdminTeachersPage`, `AddTeacherPage`, `TeacherProfilePage`, `AvailabilityEditor`, `AdminTeamPage`, `PowerRow`.
- **schedule**: `AdminSchedulePage`, `TeacherTimetablePage`.
- **attendance** (TeacherPages, AttendanceAdmin): `TeacherAttendancePage`, `SessionRow`, `RegisterPanel`, `AttMarkButtons`, `AttUnlockChooser`, `AttAdminMissing`, `AdminAttendancePage`.
- **lessons** (TeacherPages): `LessonPlannerPage`, `LessonScreen`, `LessonContentForm`, `LessonLibraryPicker`, `LessonDeliveriesList`, `DeliveryScreen`.
- **progress** (TeacherPages, StudentDashboard): `TeacherProgressPage`, `ProgressStudentTable`, `ClassAssessmentsPanel`, `ClassTargetsPanel`, `PgTrendIcon`, `StudentProgressPage`.
- **tracking** (TeacherPages): `TeacherTrackingPage`, `TrackerHub`, `HubSection`, `TrackerRow`, `TrackerDetail`, `NewTrackerModal`, `TrackerSettingsPanel`, and the spreadsheet grid: `GridCell`, `CellEditor`, `ColumnSummaryCell`, `ColumnForm`. Keyboard navigation in the grid needs its own tests.
- **homework** (Homework.jsx, the largest file with 84 pieces). Teacher: `TeacherHomework`, `TeacherList`, `TeacherTable`, `TeacherListCard`, `FolderRailItem`, `TeacherBuilder`, `AddQuestionPanel`, `QuestionEditor`, `PdfImportModal`, `TeacherOverview`, `TeacherReview`, `AnswerMarkControls`, `DeleteAssignmentModal`, `HomeworkAnalytics`. Student: `StudentHomework`, `HwHome`, `HwListRow`, `HwSubmittedRow`, `HwResultsSection`, `HwDetail`, `HwAttempt`, `HwAnswerInput`, `HwDone`, `HwSubmissionReview`, `HwResultReview`. Maths: `MathEditor` (MathLive), `MathDisplay` (KaTeX), `PromptText`, `QuestionAnswerInput`/`Display`.
- **reports** (Reports.jsx): `ReportEditor`, `RichTextEditor` (contentEditable today; becomes Tiptap, D6), `ReportReadingView`, `NewReportModal`, `RatingEditor`, `RatingValue`, `ScorePips`, `ScoreRow`, `EditList`, `TeacherReports`, `ReportCard`, `ReportTable`, `StudentReports`, `DueWorklist`, `OverdueBanner`, `TeachersSee`, `AdminReportingRules`, `AdminTemplateBuilder`, `TemplatePreview`, `AdminReportsList`/`Rail`/`Settings`/`Generate`/`Config`, `AdminAnalyticsPage`.
- **resources** (Resources.jsx): `ResourcesPage`, `ResFilterRail` (`ResRailFolders`, `ResFacetGroup`, `ResRailViewItem`), `ResourceCard`, `ResourceRow`, `ResListHeader`, `ResourceDetail`, `ResourceActions`, `ResAddModal`, `ResShareModal`, `ResRequestModal`, `ResRequestsPanel`, `ResAttachModal`, `ResWhereUsedDrawer`, `ResTypeGlyph`, `OffboardResourcesStep`, `ResStorageBreakdown`.
- **comms** (Communications.jsx). Announcements: `AnnouncementsInbox`, `AnnouncementRow`, `AnnouncementReader`, `AnnouncementCompose`, `AudienceCard`. Messages: `Inbox`, `ThreadSection`, `ThreadListItem`, `ThreadView`, `Bubble`, `NewMessageModal`, `PersonRow`, `BulkRow`. Safeguarding: `SafeguardingPage`, `ConcernForm`, `ConcernDetail`, `ConcernLog`, `FlagListItem`, `DslThread`, `DslBubble`, `EscalationContacts`, `StudentConcernsPanel`.
- **invoices** (Invoices.jsx): `AdminInvoicesPage`, `InvoiceRow`, `InvoiceDetailDrawer`, `InvMetaBox`, `InvCreateModal`, `InvReconModal` (CSV), `InvTaxModal`.
- **timesheets** (Timesheets.jsx): `TeacherTimesheetPage`, `TeacherEntryRow`, `AddEntryModal`, `AdminTimesheetsPage`, `TeacherSummaryRow`, `AdminTimesheetDetailPage`, `AdminTimesheetEntryRow`, `TsPeriodNav`, `TsSummaryRows`, `TsTypeBreakdown`, `TimesheetPrintDoc` (print).
- **centres, billing, storage** (Centres, Settings, Storage): `CentresPage`, `CentreTile`, `CentreRow`, `CentreDrawer`, `CentreCodeDialog`, `BillingTab`, `StorageAdminPanel`, `StorageOwnerPanel`, `StgCategorySplit`, `StgInsightRow`.
- **settings** (Settings.jsx): `SettingsPage`, `AccountTab`, `NotificationsTab`, `AppearanceTab` (`AccentControl`), `CentreTab` (`TermsEditor`, `WorkingHoursPaySection`, `PupilPrivacyCard`), `TeachingTab`, `CommsTab`, `PlatformTab`, `StudentSettingsPage`, `StudentCredentialModal`, `StaffSettingsPage`.
- **student** (StudentDashboard.jsx): `StudentDashboard`, `StudentSessionsPage`, `StudentSessionDrawer`, `StudentClassesPage`, `StudentClassesList`, `StudentClassCard`, `StudentClassDetail`, `ClassAnnRow`.
- **owner console** (SuperAdmin, Plans, PublicPages): `SuperAdminDashboard`, `SACentresPage`, `SAUsersPage`, `SARevenuePage`, `SAEngagementPage`, `SASystemPage`, `SASupportPage` + `SASupportSessionModal`, `SASecurityPage`, `SAPricingPage` (`PlanEditorModal`, `PlanTrialModal`, `PlanCodeModal`), `SAControlsPage` (`SAModeModal`, `SAFlagAccountsModal`, `PublicPagesCard`), `SAStoragePage`, `OnboardAccountWizard`, `SADetailRow`, `SAActionList`/`Row`, `SARegionMap`, `SourceNote`, `StatusPage`, `MaintenanceScreen`, `PreviewStrip`.
- **solo** (Solo.jsx, a separate shell): `SoloShell`, `SoloTopBar`, `SoloDashboard`, `SoloStudents`, `SoloStudentDetail` (and its five cards), `SoloTimetable`, `SoloLessons`, `SoloAttendance`, `SoloInvoices`, `SoloEarnings`, `SoloSafeguarding`, `SoloBilling`, `SoloTracking`, `SoloReports`, `SoloProgress`, `SoloInvite`, `RegisterDrawer`, `ReopenModal`, `ConcernModal`, `PaymentModal`, `SessionEnd`, `SessionLine`, `NameCell`.

---

## 5. Don't port

- **Dead code:** `KPICard`, `StatCard` and `TableRow` have no call sites; `StatBand` and `Table` replaced them.
- **Prototype tooling:** `TweaksPanel` and its 10 `Tweak*` controls; `StudentSwitcher` (index.html:376, the demo "viewing as" picker); `AttDevNudge` (TeacherPages.jsx:1712, dev clock); `CoverGallery` (becomes a Storybook story).
- **Duplicates of primitives:** Homework's `Btn`, `Card`, `Input`, `Toggle`, `Avatar`, `Ico`, `Label`, `Pill` and `LineChart`; the Settings `Toggle`; SuperAdmin's two `Switch` copies.
- **Layout helpers:** `Stack`, `Cols`, `Pad` and `Muted` (Solo); `SetGrid` and `SplitLayout` (Settings); `Mono` (Onboarding). These become flex or grid with `gap` in CSS Modules.

---

## 6. Definition of done for each component

1. Read the prototype source and every duplicate listed above. Grep the call sites and list the props and variants actually used.
2. Write typed props that extend the native element (`ComponentPropsWithoutRef<'button'>`), pass `className` through and forward the ref.
3. Style it in `Name.module.css` with tokens only. Put states in CSS (`:hover`, `:focus-visible`, `[aria-invalid]`, `[data-state]`), not in JS.
4. Write `Name.stories.tsx` with one story per variant and per state in the tables above, plus long text and a narrow container.
5. Write `Name.test.tsx` covering behaviour (keyboard, ARIA, events). No snapshot-only tests.
6. Every story passes the axe check, and the component works at 1024px and 768px.
7. Export it from `packages/ui/src/index.ts`.

---

## 7. Viewing, testing and build order

### Viewing components: Storybook

Most states never appear on screen together: a dialog is closed, a table has data, an invoice isn't overdue. A **story** is one component rendered in one state with fixed props, and Storybook lists every story in a sidebar. Each state in the tables above becomes a named story you can open directly, without making the app reach that state.

**Where it lives:** in `apps/web`. It reuses the app's Vite config and shows both `packages/ui` primitives and `apps/web` composites. It isn't a package, so the "no fourth package" rule (§13) still holds.

```bash
cd apps/web
npx storybook@latest init                 # detects Vite + React
npx storybook add @storybook/addon-a11y   # axe check on every story
npx storybook add @storybook/addon-vitest # runs every story as a test
```

```ts
// apps/web/.storybook/main.ts
stories: ['../src/**/*.stories.tsx', '../../../packages/ui/src/**/*.stories.tsx'],
```

`apps/web/.storybook/preview.ts`:

- imports `tokens.css` and `global.css` once;
- adds a toolbar control that calls `setAccent`, so per-centre branding can be checked on any story;
- adds 1024px and 768px viewports, the widths §7 requires.

**Sidebar naming:** `UI/<Name>` for `packages/ui`, `Components/<Name>` for composites, `Features/<domain>/<Name>` for feature pieces.

**A story is the component with fixed props.** Overlays are controlled (`open` is a prop), so the open state needs no clicking:

```tsx
// packages/ui/src/Dialog/Dialog.stories.tsx
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Dialog } from './Dialog';

const meta = {
  component: Dialog,
  args: { open: true, title: 'Delete class?' },
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { children: 'This removes 24 students from Year 10 Maths.' } };
export const LongBody: Story = { args: { children: 'Lorem ipsum '.repeat(300) } };
```

**Feature components** that fetch data are split into a container, which calls the TanStack Query hook, and a props-only view. Stories render the view (decision D3).

Storybook replaces the prototype's dev-only `?view=cover-gallery` page and the Tweaks panel. Don't build a "kitchen sink" route in the app: CLAUDE.md §13 forbids page ids outside `NAV_CONFIG`.

### Testing: three layers

| Layer | Tool | Catches | Where it runs |
|---|---|---|---|
| Behaviour | Vitest + Testing Library | Keyboard handling, ARIA, events fired, disabled states | Colocated `Name.test.tsx`. Reuse stories as fixtures with `composeStories` so props aren't written twice |
| Every story | Storybook's Vitest addon (browser mode, Playwright) + a11y addon | A story that crashes, a failing interaction script (`play`), an axe violation | CI, one command. This automates most of the §7 accessibility floor |
| Visual | Playwright `toHaveScreenshot()` against the built Storybook | Unintended visual changes | Added later, once the design settles (D8). Generate reference images in Playwright's Linux Docker image: fonts render differently on Windows and the comparisons would always fail |

```tsx
// packages/ui/src/Switch/Switch.test.tsx
it('toggles with the keyboard', async () => {
  const onChange = vi.fn();
  render(<Switch label="Email alerts" isSelected={false} onChange={onChange} />);
  await userEvent.tab();
  await userEvent.keyboard(' ');
  expect(onChange).toHaveBeenCalledWith(true);
});
```

### Seeing them in the real app

- **Seeds cover the hard-to-reach states.** `supabase/seed.sql` (synthetic data only) includes an overdue invoice, a partly paid invoice, an at-risk student, an active cover teacher, an unclaimed invite, a centre with no classes, a retention-locked file and a report past its due date.
- **Preview deploys.** Every PR gets a Vercel preview (runbook) to click through against real data.
- **Playwright smoke tests** in `e2e/` sign in as each role and load each role's main pages.

### Build order

1. Foundations (§1): tokens, global CSS, fonts, `Icon`.
2. Port the class-cover kit (`class-covers-kit/`) first. It is already TypeScript with CSS Modules and tests, so it sets the pattern every other component follows.
3. The ★ core primitives and composites.
4. Everything else as the feature slice that needs it arrives. Designing all 40 primitives up front means guessing at their props.
5. Every component meets §6 before it's merged.

---

## 8. Decisions

**Copied into the authoritative docs on 11 December 2026:**
- the development plan: decisions #72–#81, with D9 (charts) as an open ruling;
- monorepo CLAUDE.md §2, §7, §8, §12 and §13.

Those docs now win where this table and they disagree. The places originally listed for updating were:

- **The development plan's decisions table:** D1–D8 and D10–D13 as decisions, with D9 noted as open.
- **Monorepo CLAUDE.md §7:** Motion's runtime styles as the one exception to the inline-style ban (D11); `prefers-reduced-motion` added to the accessibility floor.
- **Monorepo CLAUDE.md §12–§13:** Storybook and story files in the testing table and the "where does it go" table, plus the D3 carve-out next to "No mocks in `apps/web`".

| # | Decision | Outcome, or options and recommendation | Status |
|---|---|---|---|
| D1 | Component workbench | **Storybook, in `apps/web`** | Decided 11 Dec 2026 |
| D2 | Accessibility foundation and component sourcing | **React Aria Components is the foundation. Other libraries are used selectively and ported into CSS Modules.** See the D2 policy below | Decided 11 Dec 2026 |
| D3 | Story props versus "No mocks in `apps/web`" | **Carve-out:** `*.stories.tsx` may hold literal example props and are never imported by app code. Feature components split into a container (calls the hook) and a props-only view; stories render the view | Decided 11 Dec 2026 |
| D4 | When to build primitives | **The ★ core set first, then each remaining primitive when the feature slice that needs it arrives** | Decided 11 Dec 2026 |
| D5 | Date and time inputs (39 in the prototype) | **React Aria DateField, DatePicker and TimeField, with the locale fixed to en-GB** so every user sees dd/mm/yyyy whatever their browser's locale | Decided 11 Dec 2026 |
| D6 | Rich-text editor for report comments (stored as sanitised HTML; needs bold, italic, bullet list, link) | **Tiptap**, headless and styled with CSS Modules, limited to those four extensions. Its HTML output is still sanitised on the server and with DOMPurify at render (CLAUDE.md) | Decided 11 Dec 2026 |
| D7 | Icons | **`lucide-react` behind our own `Icon`.** Callers use `<Icon name="…" />` with a typed name list, never Lucide directly, so the set stays swappable. shadcn/ui and Origin UI use Lucide too, so ported designs need no icon swaps | Decided 11 Dec 2026 |
| D8 | Visual regression testing | **Later, with Playwright** `toHaveScreenshot()` against the built Storybook, once the design settles. Reference images come from Playwright's Linux Docker image | Decided 11 Dec 2026 |
| D9 | Charts | **Deferred; may be a mix** of Recharts and visx. Decide before the first chart primitive is built (charts aren't in the ★ set). If it is a mix, both sit behind the same `packages/ui` chart wrappers (`ChartCard`, tooltip, legend, token colours), so a chart looks the same whichever library draws it | Deferred |
| D10 | Hosting Storybook | **Local only** (`npm run storybook`). Move to a Vercel deploy when someone else needs to review components | Decided 11 Dec 2026 |
| D11 | Animation | **CSS first:** transitions, keyframes and React Aria's `data-entering` / `data-exiting` attributes cover overlays, hovers and tab indicators. **Motion only where CSS can't:** layout, shared-element and gesture animations. Amend CLAUDE.md §7 so Motion's runtime styles are the one exception to the inline-style ban | Decided 11 Dec 2026 |
| D12 | Mantine | **`@mantine/hooks` only:** style-free utility hooks. No Mantine components, provider or stylesheet | Decided 11 Dec 2026 |
| D13 | Toasts | React Aria's Toast if it is stable when the primitive is built; otherwise Sonner in unstyled mode | Default |
| — | Maths input and display | KaTeX + MathLive, as in the prototype. No settled alternative | Default |

### D2 policy: UI libraries

Decided 11 Dec 2026. The rules, as given:

1. **Accessibility:** React Aria Components is the primary foundation for accessible interactive components: dialogs, menus, tabs, switches, comboboxes and date pickers.
2. **Styling:** pure CSS and CSS Modules throughout. No Tailwind, no utility-first CSS, nothing that depends on Tailwind.
3. **Other libraries** (Mantine, shadcn/ui, Aceternity UI, Magic UI, Origin UI, HeroUI and others) are used selectively, where they offer a genuine benefit. Not every library has to be used.
4. **Visual quality:** clean, modern, premium interfaces. Specialist libraries for animation, micro-interactions, transitions and standout components where they fit.
5. **Charts** come from a dedicated library such as Recharts or visx.
6. **One design system:** typography, spacing, colours, borders, shadows, radii and interaction states are consistent across the app.
7. **Code quality:** no unnecessary dependencies, duplicate components or conflicting styling systems. Reuse existing components.

Libraries are tools, not competing design systems. Components are adapted to CSS Modules rather than bringing in Tailwind.

**How each library fits these rules:**

| Library | What it is | How it's used |
|---|---|---|
| React Aria Components | Unstyled, accessible components (Adobe) | Installed. The behaviour layer under every interactive primitive in `packages/ui`. Styled through `className` and `data-*` attributes |
| shadcn/ui | Copy-paste components: Tailwind on Radix | Design source. Take the look and structure, rebuild on React Aria, restyle as a CSS Module. Radix is not installed, so there is one accessibility layer |
| Origin UI | Copy-paste shadcn-style variants in Tailwind | Same as shadcn/ui: a source of variants (inputs, steppers, tables) to rebuild |
| Aceternity UI, Magic UI | Copy-paste animated components: Tailwind + Motion | Port individual effects into CSS Modules, using Motion only where CSS can't do it (D11). They are built mainly for landing pages, so many effects suit the marketing site more than the app. Check each component's licence: both have paid Pro tiers |
| HeroUI | Installable library built on React Aria, styled with Tailwind | Reference only: it can't be installed without Tailwind. It shares our React Aria foundation, so its components map directly onto ours |
| Mantine | Installable library with its own CSS, theme and accessibility layer | `@mantine/hooks` only (D12). Its components would be a second design system |
| Motion | Animation library | Only where CSS can't do the animation (D11) |
| Tiptap | Headless rich-text editor | Report comments (D6) |
| Recharts / visx | Charting libraries | Deferred, possibly both (D9), behind one set of `packages/ui` chart wrappers |
| lucide-react | Outline icon set | Behind our `Icon` wrapper only (D7) |

**Where this meets the current monorepo docs:**

- CLAUDE.md §7 bans inline `style={{}}` except for passing custom properties. Motion writes inline styles at runtime, so using it needs an amendment to §7 (D11).
- §7's visual language (hairline borders over heavy shadows, generous whitespace) governs. Glow, spotlight and particle effects are adapted to the tokens, not copied as they are.
- Every animation respects `prefers-reduced-motion`. This belongs to the accessibility floor.
- A ported component comes in through the §6 checklist like any other: tokens only, stories, tests, axe.
