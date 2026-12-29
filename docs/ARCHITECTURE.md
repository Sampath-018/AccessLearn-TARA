# AccessLearn Campus architecture

AccessLearn uses React and Redux Toolkit for the interface. Vite builds the frontend. The Express API serves the compiled app and uses PostgreSQL or the local PGlite practice store.

## Teaching and attendance

The dashboard, student directory, enrolments, attendance and reports load from src/campus. Their API is in server/routes/campus.mjs. The admin router enforces the administrator role for every route. The separate student attendance route uses the authenticated student ID and excludes unmarked entries and void registers. Authorised student access to lessons and tests requires a published course and an enrolment. The enrolment route checks the assigned-only setting within a transaction.

Migration 009 adds courses.assigned_only, quiz_attempts.course_ref, class_sessions and attendance_entries. A dated class holds one row per student. A register refresh only adds missing students. A save compares the supplied revision while holding the session row lock and validates all student IDs in a single transaction. Stale reports cannot overwrite a newer register. Voiding retains the entry history in storage and excludes that register from active reports.

The attendance policy is in shared/attendance.mjs. The accessibility defaults, selectable values and switches are in shared/preferences.mjs. The account API validates those settings, including upgraded preferences from previous versions. The root document applies the current values, and src/campus.css defines desktop, mobile, quiet, reduced-motion and print layouts.

## Code studio and research

The /studio route loads the CodeMirror editor separately. Source files are text. For signed-in users the /api/studio routes use the session owner plus project ID. Saves and deletes check a revision number so an older tab cannot silently overwrite the latest saved copy. The browser validates titles, names, duplicates and size before a save. The server repeats the checks and stores each project as a JSON file list. Guest saves use local storage.

The isolated /api/studio-preview document receives a single project on Run through a window message. The iframe omits same-origin permission and its own response policy blocks external resource loading. The app only accepts console messages from the active preview window. The project ZIP contains flat source files and an independent VS Code workspace.

The administrator route /admin/research reads packaged measurements from a manifest. Downloads use four fixed file paths. The optional reference import re-parses the original reports and stores only new measurements in one transaction. Administrator exports are generated from database measurements separately.

## Learning and storage

The local practice launcher in scripts/demo.mjs uses a separate PGlite database. It reserves a single loopback port before opening the store and seeds the samples once. The regular service in server/index.mjs continues to use the pg driver and the configured PostgreSQL database. Both routes share server/app.mjs and the same migration scripts.

The student summary fetches lesson titles, order, completion and last attempts within published enrollments. It uses the first incomplete lesson in module order for resumption. A quiz score remains separate from lesson completion. The dashboard shows the total attempts while the detailed history displays at most 200. Course outlines still omit lesson bodies and answer keys.

Use src/pages/LearningIndex.jsx for the lesson and quiz lists, src/components/CourseCard.jsx for resumption and src/reading.css for the new reading modes. Dark mode defaults to off for pre-existing accounts. High contrast takes precedence.

## Runtime flow

1. Public visitors read course outlines and accessibility information.
2. Registration creates a student only; a separate owner-operated CLI creates administrators.
3. Express issues a random opaque session cookie. PostgreSQL stores only its SHA-256 hash. Every protected endpoint validates the session and role.
4. React routes render public, student and administrator workspaces.
5. Redux holds session display state, accessibility preferences, learning state and status announcements.
6. Lesson completion and quiz submissions go through the REST API. PostgreSQL is authoritative.
7. Accessibility Version preferences update the UI immediately; explicit Save to account persists them.
8. Research tools measure outside the ordinary learning flow. Recorded runs are stored by administrators and grouped for comparison in Final Version.

## Source map

| Area | Files |
|---|---|
| Route structure and guards | src/App.jsx |
| College contacts and logo | src/config.js, src/components/CollegeHeader.jsx, public/college-logo.png |
| Reactive state | src/store.js |
| Public, student, admin screens | src/pages/, src/layouts/ |
| Request boundary | src/services/api.js |
| REST API and session handling | server/app.mjs, server/security.mjs |
| Learning queries | server/catalog.mjs |
| Content administration | server/routes/admin.mjs |
| Research imports | server/routes/research.mjs |
| Pure comparison and CSV functions | shared/research.mjs |
| Additive schema migrations | database/migrations/ |
| Setup and owner commands | scripts/ |
| Database diagnostics and readiness | server/database-errors.mjs, server/readiness.mjs, scripts/db-check.mjs |
| Database preparation | scripts/db-prepare.mjs |
| Automated integration checks | tests/app.test.mjs, tests/database-startup.test.mjs |

## Data relationships

Users have sessions, enrollments, lesson completion records, quiz attempts and accessibility preferences.
Courses contain ordered modules; modules contain ordered lessons and one optional quiz.
Quizzes contain questions and options. Exactly one option per question is validated as correct.
Attempts keep an immutable question/answer snapshot, so later quiz edits do not rewrite past results.

Audit and research records live in the same PostgreSQL database as separate tables. There is no unnecessary second database. A separate analytics database is a future scaling choice, not required by this academic architecture.

## Edition behavior

We use cumulative snapshots of one maintained codebase. Open edition.json to identify the practical. Shared source can contain tasks for other stages, but both the routes and API enforce the current stage. Pending screens say **To be done**. Changing that message does not enable a pending feature or disable a working one.

When you start a database version, server/readiness.mjs checks the connection, migration history and required tables before the API begins listening. The development launcher starts Vite only after the API reports readiness. Use db:prepare explicitly when we initialize or upgrade a database; ordinary startup performs read-only checks.

Base Version deliberately uses in-memory demo data. No Base Version identity or progress is real.
Account Version uses real accounts but a read-only sample catalogue.
Learning Version onward uses database courses and learning records.
Initial Prototype browser progress is not migrated automatically. Do not represent it as authenticated historical results.

## Deliberate limits

- No payments, email verification, password-recovery email, SSO, multi-institution tenancy, collaborative editing or AI personalization.
- No direct media upload UI. Add owned video/caption files under public/media before building, or use HTTPS media URLs with appropriate CORS.
- No service worker, offline lesson cache or installable PWA in this delivery. These are optional future extensions; authenticated content is not cached offline accidentally.
- You can unpublish a course or delete content after confirmation. Deletion of lessons removes their completion history. Grade snapshots and historical registers are retained.
- The admin directory and matching teaching reports load full result sets. The learner results page returns the 200 newest attempts. Research exports return up to 1,000 matching runs. Activity shows 50 per page.
- CLI owner access is required for initial admin creation. No seeded admin password is shipped.
- Session lifetime: 12 hours, no silent renewal. Account suspension or password change revokes sessions.
- Rate limiting is per Node process; use a shared store and operational safeguards before multi-instance public deployment.
- Rendering, keyboard use, screen readers, real phones and actual deployment must be verified in the target environment.
- See research/evidence for local automated observations. Screen-reader behavior, certification and battery savings remain unverified.
