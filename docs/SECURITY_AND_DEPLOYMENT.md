# Deployment preparation

This is a classroom build. Use separate test accounts, check the deployment configuration and plan backups before using real data.

## Campus deployment checklist

- The administrator role covers all courses and students in this installation. Give it only to trusted staff who need this level of access. Students keep ownership of their own code projects.
- Use a different initial password for each student, deliver it privately and have the student change it in Profile. There is no forced first-login password change. Use ALLOW_REGISTRATION=false to restrict new student accounts to staff creation on PostgreSQL.
- A published, restricted course still has a public outline. Public media URLs can be opened outside AccessLearn. Store sensitive materials in a suitably protected service.
- Attendance notes become visible to the marked student. Establish a correction process, access controls for exports and a retention policy before using real names. Voiding a register and suspending an account retain underlying records.

- Keep the demo launcher on the local machine. Anyone with access to that operating system profile can use local administrator recovery. A hosted installation should use a separate PostgreSQL service and its own account recovery procedure.
- Deploy the server/studio-frame.html file with the Express source. Preserve the sandbox, the frame policy and the stricter policy on the main site. The editor supports trusted classroom exercises. Running arbitrary hostile programs or controlling CPU consumption requires a separate execution environment.
- Include the packaged research/bundles and research/evidence directories for administrator downloads and reference import. Serve only the compiled frontend as static files. Keep database settings, backups, source directories and logs outside the public web root.
- Inspect manual notes and URLs before distributing measurement exports.

## 1. Start locally first

Check registration, login, enrolment, completion, test scoring and attendance. Restart the server and confirm the records are still available before deploying.

## 2. Choose a host that can run the stack

You need a Node.js service plus PostgreSQL. A normal PHP-only XAMPP or shared public_html setup cannot run the Express process by copying these files alone. Use a suitable Node-capable server/service. The application serves its own compiled frontend; keep frontend and API on one origin.

Do not buy a hosting plan before confirming Node service support, PostgreSQL connectivity, TLS, environment variables, backups and a supported Node version. This package does not depend on one provider's dashboard.

## 3. Production build and runtime

On the build machine:

~~~cmd
npm.cmd ci
npm.cmd run build
npm.cmd test
~~~

Transfer the source, lockfile, database migrations, shared modules and dist folder, but NOT .env, node_modules from another operating system, tests with real data, or backups.

On the production host, install with npm ci --omit=dev. Configure private environment variables:

- NODE_ENV=production
- PORT=the port assigned by your host
- DATABASE_URL=your private connection string
- DATABASE_SSL=true when the remote database requires verified TLS
- ALLOWED_ORIGINS=https://your-real-domain.example (no trailing slash)
- ALLOW_REGISTRATION=false initially; enable only when you intend to accept students
- TRUST_PROXY=1 only if exactly one trusted reverse proxy sits in front of Node and direct access to Node is blocked. Otherwise configure the actual topology.

Never set certificate validation to false. For a private CA, configure Node's trusted CA mechanism; keep DATABASE_SSL=true.

Run npm run db:migrate once for the release, then npm run db:check. Run npm run db:seed only if you want the sample curriculum. Run npm run admin:create in a trusted interactive terminal once. Start the service with npm start under your hosting platform's process supervisor. Keep db:prepare for classroom setup when adding the sample curriculum is intended.

Use HTTPS before real login. Production session cookies are Secure, HttpOnly and SameSite=Strict. Do not set NODE_ENV=production while testing plain HTTP localhost; the secure cookie will not work there.

## 4. Reverse proxy

The optional deploy/nginx.conf.example illustrates one same-origin HTTPS reverse proxy. Replace all domain and certificate placeholders. Obtain a certificate through your host's supported TLS workflow. Do not run the example unchanged.

Block public inbound access to PostgreSQL. Only the application host and authorized administration clients should connect. Block direct public access to the Node port when trusting a proxy.

## 5. Acceptance before publication

- Use a new database password; never expose .env or backup files.
- Create the administrator with your own private email/password.
- Replace college contact/social placeholders in src/config.js.
- Confirm authorization to publish the college logo and name.
- Test a real student and a separate admin account in separate browser profiles.
- Attempt admin API access as a student and confirm rejection.
- Restart Node and PostgreSQL; ensure progress, results and settings remain.
- Verify deep links such as /student/results on a reload.
- Use HTTPS and test session cookies, logout, suspension and origin validation.
- Test keyboard-only and screen-reader flows and 320px/200% text settings.
- Supply captions/transcripts for any added instructional video.
- Run actual accessibility and performance audits.
- Review dependency advisories, monitoring, log retention and data retention.
- Set ALLOW_REGISTRATION=false when we are using existing accounts for a closed classroom demonstration.
- Implement email verification/recovery and stronger operational controls before open public enrollment.

## Backups and restore

Use pgAdmin's Backup action on the accesslearn database, Custom format. Keep backups outside the project folder, restrict access and encrypt them at rest. Make a backup before every upgrade. PostgreSQL backups contain personal information and password hashes; do not upload them into a public repository or send them in chat.

Test restoring a backup to a SEPARATE database, then point a local copy's .env at it. Do not test restore over the only working database. Downward schema migrations are not provided. To roll back, restore the pre-upgrade backup into a separate database and run the matching previous source.

## Data handling

The site stores names, email addresses, password hashes, sessions, enrollment/progress/results and preferences. Optional Web Vitals link timing observations to the signed-in user and a page pathname; they do not collect query strings or typed text. Access to research data is admin-only.

Set an appropriate retention period and perform housekeeping on performance_samples and audit_history only under your approved backup/retention process. There is no automatic deletion job in this package. Avoid recording personal details in experiment names, condition text or imported reports.
