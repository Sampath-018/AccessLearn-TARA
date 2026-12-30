# Getting started on Windows

## Choose the right database

| If you previously used | Keep using | Location |
|---|---|---|
| RUN_DEMO.cmd or npm run demo | The demo launcher | Local practice data, http://127.0.0.1:6810 |
| npm run dev with PostgreSQL | The development setup | Your configured PostgreSQL server, http://localhost:5173 |

The two modes have separate accounts and records. Back up the existing data before the first Campus startup. For the demo, stop it with Ctrl+C and copy the whole %USERPROFILE%\.accesslearn-tara\classroom folder to a private backup location. For PostgreSQL, use a database backup. Stop any older instance before opening the new version. Extract the entire ZIP into a fresh folder.

## Local practice

Use Node.js 24 with npm. The minimum application version of Node.js is 22.12. The optional measurement tools have additional requirements. Internet access is needed to install the packages on first launch.

1. Open RUN_DEMO.cmd in the extracted folder.
2. Select 1 to start or 2 to create a new admin. For an existing demo administrator whose password you forgot, choose 3 and use the same email. Enter a new password of 12 to 128 characters twice. The terminal hides your typing.
3. Keep the window open and use http://127.0.0.1:6810 in the browser. Sign in with your existing credentials or register a student account.
4. Stop with Ctrl+C before backing up %USERPROFILE%\.accesslearn-tara\classroom. Copy the entire folder to a separate location. Do not delete the original when upgrading.

The practice database belongs to the current Windows profile. The recovery option requires access to that profile. It changes the chosen demo admin password and signs out old sessions for that admin. It cannot recover credentials for a separate PostgreSQL installation.

## Fixing npm folder errors

Open the folder containing RUN_DEMO.cmd and type cmd into the File Explorer address bar. Check both files.

~~~cmd
dir package.json
dir package-lock.json
~~~

If either file is missing, extract the full ZIP into a fresh folder. npm ci needs both files. An empty package created with npm init cannot start AccessLearn. An interrupted install can be retried from this folder.

~~~cmd
npm.cmd ci --include=dev
npm.cmd run demo
~~~

## PostgreSQL development

For a new database, start a local PostgreSQL server. In pgAdmin, create a login role called accesslearn with a strong password. Create a database called accesslearn and assign that role as owner. Use a regular login role without superuser privileges. Keep the database password separate from the website sign-in.

For an existing installation, back up the database and copy your private .env from the previous working folder to this extracted folder. Existing .env settings are kept by setup. If they need editing, run npm.cmd run setup -- --edit.

Run SETUP_WINDOWS.cmd and then START_WINDOWS.cmd, or run the following in Command Prompt. Use the PostgreSQL role password when setup asks for it.

~~~cmd
npm.cmd ci --include=dev
npm.cmd run setup
npm.cmd run db:prepare
npm.cmd run db:check
~~~

Create an administrator once if the database has none.

~~~cmd
npm.cmd run admin:create
~~~

Start development.

~~~cmd
npm.cmd run dev
~~~

Open http://localhost:5173. Vite forwards API requests to port 3001. Check that the origin is listed in ALLOWED_ORIGINS in .env. Never publish that file. If a migration check fails, keep the data intact and follow the database repair guide.

For an existing PostgreSQL database where you intentionally removed sample courses, use npm.cmd run db:migrate followed by npm.cmd run db:check in place of db:prepare. Preparation also seeds missing samples. Campus requires migrations 003 to 009.

## Classroom walkthrough

1. Sign in as an administrator. Open Courses, create a draft, add a module and a lesson and publish when ready.
2. In a separate browser profile, register a student, find the course and enroll. Complete a lesson, answer a quiz and verify that progress survives sign-out and sign-in.
3. Change the reading preferences. Check keyboard navigation and focus in the lesson and quiz.
4. Open Code studio from the lesson. Run a starter, save your changes, then reopen the project and download the source ZIP.
5. As the administrator, assign a student and generate a register under Attendance. Save a mark and verify the student sees it in My attendance. Check the results in Reports. The teaching guide covers the complete workflow.
6. As the administrator, open Research bundles. Download the complete set or import the catalogue reference runs for comparison. Keep your own experiment names distinct.
