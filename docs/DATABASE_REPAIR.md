# Troubleshooting a PostgreSQL installation

Use this guide with a separate PostgreSQL server. The Windows practice demo upgrades automatically. Before making changes, keep a private backup and check which mode you previously used.

## 1. Check the version folder

Stop the running app with Ctrl+C. Extract the revised version into a separate folder. Copy its actual path from File Explorer, use cd /d with that path in quotation marks, and check:

~~~cmd
dir package.json
type edition.json
~~~

The version printed must match the practical you are testing. Run all following commands from this folder.

## 2. Choose our starting point

| Your situation | Our next step |
|---|---|
| You already have a working AccessLearn database | Back it up in pgAdmin and copy your private .env from the working project into this new folder |
| You installed Node but never installed PostgreSQL | Complete the PostgreSQL installation, role and database steps in the classroom guide |
| PostgreSQL exists, but the project has never connected | Create the accesslearn role/database if needed, then run setup |
| The settings were copied from .env.example | Use setup -- --edit to replace the example password with the actual database-role password |

Installing npm packages alone does not prepare PostgreSQL.

## 3. Run the connection check

~~~cmd
npm.cmd ci
npm.cmd run db:check
~~~

Read the error code and instruction. This check is read-only: it does not delete records or apply migrations.

If it reports missing settings, run:

~~~cmd
npm.cmd run setup
~~~

If it reports incorrect settings or a rejected password, run:

~~~cmd
npm.cmd run setup -- --edit
~~~

Enter the password for the PostgreSQL role accesslearn. This is separate from the website admin password and may differ from the postgres administrator password.

Setup tests the connection before saving. It keeps previous settings if the connection test fails.

## 4. Prepare this version's schema

Once the connection settings are correct, back up an existing database and run:

~~~cmd
npm.cmd run db:prepare
npm.cmd run db:check
~~~

I want you to see the PASS message before starting the website.

Preparation applies any missing migrations and adds missing sample courses. It preserves existing accounts, progress and course edits. Campus requires migrations 003 through 009. Studio used migrations 003 through 008. Keep earlier migration files unchanged. If you have deliberately removed sample courses, use npm.cmd run db:migrate followed by npm.cmd run db:check to avoid reseeding them.

## 5. Follow the specific error

| Error code or symptom | What I want you to do |
|---|---|
| DATABASE_CONFIG_MISSING | Copy your working private .env into this version folder, or run npm.cmd run setup |
| DATABASE_CONFIG_PLACEHOLDER / DATABASE_CONFIG_INVALID | Run npm.cmd run setup -- --edit and enter real database settings |
| ECONNREFUSED | Press Win+R, enter services.msc, locate the PostgreSQL service and start it. Check that its port matches setup |
| ENOTFOUND / EAI_AGAIN | Correct the host; use localhost for PostgreSQL on this computer |
| ETIMEDOUT / DATABASE_TIMEOUT | Check the service, host, port and permitted network connection |
| 28P01 | Correct the password for the database role accesslearn, then rerun setup -- --edit |
| 28000 | In pgAdmin, check that accesslearn exists and Can login is Yes; check its connection permission |
| 3D000 | Create the database with the configured name and owner, or correct the name in setup |
| 42501 | Check ownership/permissions. For our fresh classroom setup, accesslearn should own the accesslearn database; do not solve this by making the app a superuser |
| DATABASE_SCHEMA_MISSING | Run npm.cmd run db:prepare to initialize this project database |
| DATABASE_UPGRADE_REQUIRED | Back up, then run npm.cmd run db:prepare from the current version folder |
| 42P01 / 42703 | Check the folder and apply missing migrations with db:prepare; if the error persists, keep the data and ask for help |
| DATABASE_SCHEMA_DAMAGED | Migration history exists but a required table/column is missing. Keep the database intact and use matching source/backup or request help; a completed migration will not rerun automatically |
| DATABASE_MIGRATION_CHANGED | Restore the original migration file from the matching project package. Do not alter schema_migrations or delete data |
| 42P07 | Existing tables have no matching migration history. Use a separate empty database for a fresh installation or a matching source/backup |
| DATABASE_TLS | Use the documented local settings for local PostgreSQL; for a remote service use its required verified TLS configuration |
| API port already in use | Stop the older AccessLearn process with Ctrl+C before starting the current one |
| No administrator exists | Run npm.cmd run admin:create once; use a new email rather than an existing student's |
| No courses yet | Run npm.cmd run db:seed for samples, or create content as the administrator |

For a local PostgreSQL installation, the example configuration uses DATABASE_SSL=false. For a remote database, follow its certificate requirements. Keep remote certificate verification enabled.

The error-code meanings follow the [PostgreSQL error-code reference](https://www.postgresql.org/docs/17/errcodes-appendix.html); the DATABASE_ messages are this project's own setup checks.

## 6. Start and verify the full flow

~~~cmd
npm.cmd run dev
~~~

Open http://localhost:5173 only after the terminal shows that the API and frontend are ready. Test registration/login, open an admin screen, and save one classroom change.

In Campus, open Audit history, Enrolments, Attendance, Reports and Research comparison.

If an error remains, show me the exact error code and the failing command or page. A cropped screenshot of db:check output and the error message is useful. Leave passwords, connection strings and your private .env file out of the screenshot.

The package has automated database checks, but those cannot tell us which password, Windows service or port is configured on your computer. We will use this output to identify the remaining local issue.
