# Campus 9.0.0 · 21 December 2026

- Added an administrator dashboard with teaching shortcuts and enrolment totals.
- Added individual and group course assignment, restricted enrolment, student creation, editing and suspension, plus module, lesson and test editing and removal.
- Added class registers, correction checks, personal attendance, detailed test reviews, CSV exports and print views.
- Added a responsive glass interface, animated illustrations, 27 accessibility settings and four presets.
- Added migration 009 and preserved migrations 003 through 008. Updated the research evidence and included an illustrated teaching guide.

# Studio 8.2.0 · 21 December 2026

- Refreshed the catalogue, dashboards, admin course creation and sign-in page.
- Added an isolated code editor with file tabs, preview, console, saved projects, source import and ZIP download. Added a desktop VS Code workspace with tasks.
- Added four packaged evidence downloads, reference import with duplicate checks and administrator experiment exports.
- Added a local practice password reset option to the Windows launcher and put package.json at the archive root.
- Added migration 008 without changing 003–007.

# Final Version · 21 December 2026

- Added a persistent, local practice database and an optional Windows launcher. Existing PostgreSQL migration files stay unchanged.
- Preserved the college logo, added Lessons and Quizzes navigation, and hid missing contact or social addresses until configured in src/config.js.
- Restored the chosen course after sign-in, made enrollment status explicit and added lesson resumption, completion labels and latest quiz scores.
- Added saved dark mode, improved keyboard focus and quiz validation, and corrected narrow layouts. Workspace headers now scroll with the page to keep targets clear.
- Preloaded the existing logo and reserved catalogue space to reduce visible layout shifts.
- Added repeatable browser and Lighthouse scripts, local evidence and a Windows quick start. The release updates just the Final Version.

# Earlier classroom revision · September 2026

## Changes in this revision

- Pending feature pages and related messages now say **To be done**, including the API and demo fallbacks.
- The classroom guide addresses students directly in the instructor's voice, with practical tasks, source-file walkthroughs and demonstration checkpoints for every stage.
- The guide explains both ZIP extractions and the quoted Windows cd /d command.
- A dedicated database repair guide covers Account Version–Final Version, including first installations of Administration Version, Evaluation Version and Final Version.
- Setup checks the PostgreSQL connection before saving settings. Use setup -- --edit to correct an existing connection without manually encoding a password.
- db:prepare applies required migrations and adds missing sample courses. db:check checks the connection, all required migration records and the expected tables/columns.
- Development startup waits for database/API readiness before starting Vite. Failed startup returns a failing exit code instead of leaving a seemingly ready frontend.
- Database failures have specific terminal instructions; production browser messages keep connection details private.
- SETUP_WINDOWS.cmd provides a guided local setup sequence. Restart dev after server or private-setting edits; frontend changes retain Vite refresh behavior.
- Existing migration SQL files are unchanged. Existing accounts, course edits and learning records are preserved by normal migration/seed reruns.

## Database testing scope

See VALIDATION.md for the automated fresh-installation and upgrade checks. The error originally observed on the user's Windows machine was not supplied verbatim, so its exact local cause has not been established. The revised checks expose that cause without guessing a password, removing the database or replacing PostgreSQL with a demo.

Each version keeps its original cumulative functionality. The To be done wording applies to pending work. All seven ZIPs include the revised source and guide.
