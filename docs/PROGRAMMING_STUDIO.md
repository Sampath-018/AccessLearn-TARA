# AccessLearn Code Studio — programming IDE

The existing web preview remains available under HTML / CSS / JS. Select C, C++, Java or Python to create a source project. Entry files are main.c, main.cpp, Main.java and main.py. Sign in before running programs. Guests can edit and save locally; account projects use the original database and ownership checks. Save project files, download the selected source or export a ZIP with all files. Load one of 12 sample programs for each language. Test cases have separate stdin and optional expected output. Input is supplied before a run, not a live terminal. Results are from the last submission.

## Free local compiler (recommended for the college demo)

A private self-hosted Piston instance has no per-submission API charge. It requires Docker with Linux containers and cgroup v2, downloads and a working internet connection during installation. The official Piston container uses privileged access to the Linux VM, so use a dedicated isolated development machine/VM and never mount the AccessLearn project, database, Docker socket or credentials into it. No student code is executed by Node on the AccessLearn host. Use a separate, maintained compiler VM with authentication/network isolation for production use.

1. Install Docker Desktop for Windows from https://docs.docker.com/desktop/setup/install/windows-install/ (education is eligible for free Docker Desktop use; check license terms).
2. Start Docker Desktop with Linux containers. Complete any WSL2 installation/restart prompts.
3. In the AccessLearn project run: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-piston.ps1
4. The script installs the official sandbox and C/C++ (GCC), Java and Python runtimes in its own Docker volume, binds only 127.0.0.1:2000, and performs actual execution checks before adding these two settings to .env:
   STUDIO_EXECUTOR=piston
   PISTON_URL=http://127.0.0.1:2000
5. Restart AccessLearn. Keep Docker Desktop running. If the service is unavailable, the IDE explicitly reports that; it never generates fake output.

Stop the local compiler when not using it: docker stop accesslearn-piston
Start it again: docker start accesslearn-piston

## Optional hosted Judge0 (administrator-provided authorized endpoint)

Configure STUDIO_EXECUTOR=judge0 and JUDGE0_URL=https://judge0-ce.p.rapidapi.com or another authorized Judge0 CE base URL. Use JUDGE0_RAPIDAPI_KEY for RapidAPI, or JUDGE0_AUTH_TOKEN and JUDGE0_AUTH_USER for your own service if required. The provider may charge per execution; do not use without consent. Credentials are server-side and must not be committed or sent to TARA. Verify language IDs against /languages: JUDGE0_C_ID=50, JUDGE0_CPP_ID=54, JUDGE0_JAVA_ID=62, JUDGE0_PYTHON_ID=71 are common defaults. Multi-file programs need Judge0 language 89 enabled. A private supported Linux installation of Judge0 may alternatively be used.

## Editor

Install the Monaco package on an internet-connected project computer using npm.cmd run studio:install-monaco, then npm.cmd run build. The application uses Monaco on supported desktop browsers if it is installed, otherwise the existing CodeMirror editor with highlighting, line numbers, search/replace and keyword completion. Touch input uses a native accessible textarea with search and replace because Monaco does not officially support mobile browsers. The app honors font scale and high contrast. Full automatic formatting is available only when an installed formatter supports that language; no destructive fake formatter is used. Ctrl+S saves and Ctrl+Enter runs. Tab moves through the application (Monaco supports Ctrl+M to toggle Tab focus mode).

## TARA

Select Ask TARA in the editor toolbar; the selected file and bounded compiler diagnostics attach to the existing multilingual assistant. No source is sent until the student enables the existing AI provider and sends a question. Remove any secrets first. The assistant does not automatically edit the code.

## Verification

npm.cmd test — unit/backend tests.
npm.cmd run test:studio — existing web preview and project browser tests.
npm.cmd run test:studio:programming — browser and backend integration using a test-only compiler HTTP fixture (not evidence of actual compilation).
npm.cmd run test:studio:live — actual execution against the configured sandbox: C, C++, Java, Python using standard input, compile failure and runtime failure. The live check also tests C helper sources and headers plus Java helper classes with Piston, or multi-file Java with Judge0.
Running the last command on a hosted provider can incur charges. A successful live test is required before claiming production compilation is verified.

Security: file validation, owned account storage, same-origin authentication, 8 run requests per user/minute, one active run per user, max four concurrent submissions, 5 independent cases, resource limits, network-disabled sandbox configuration, bounded service response, never run source on the main app server. A cancelled browser request stops polling but an already-started remote job may continue until its sandbox limit; no service credentials appear in the browser.


## Programming catalogue

The built-in catalogue now contains C, C++, Java and Python. Each course has three modules, six lessons and three knowledge checks. Course and lesson links open the corresponding language and practice sample. A normal Code Studio visit reopens the most recent saved project or starts C; HTML/CSS/JS remains an optional project type. On first local demo restart the four courses are seeded and the three previous built-in courses are unpublished, not deleted. Teacher-created courses are retained. Existing hosted installations can run npm.cmd run db:seed to apply the catalogue update.

For per-user Docker Desktop installations on Windows, the setup script also detects the executable under LocalAppData. Run it from your own PowerShell with Docker Desktop running if a restricted editing environment cannot access the Docker engine.

## Verified local package installation (Windows fallback)

If Docker can run Piston but its container cannot fetch the official GitHub releases, and Windows itself can reach the official package index, run the following in standalone Windows PowerShell from the AccessLearn-TARA checkout:

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-piston-offline.ps1

The process-only execution policy override does not change your Windows execution policy. The script verifies the existing official Piston container, downloads the official package index and GCC 10.2.0, Java 15.0.2, Python 3.12.0 release archives (about 1.15 GB), checks SHA256 for each before installing, and uses a temporary local repository available only at 127.0.0.1:2001 inside the temporary Piston container's network namespace. The repository helper has no published ports, no privilege, and a read-only mount of the dedicated verified archive folder. The original container is stopped only after downloads and verification, its package volume is retained, and it is restarted afterward. The script removes only the temporary containers it creates; the verified cache is Git-ignored under test-data/piston-offline-cache. The original .env is updated only after actual live checks succeed. No DNS, firewall, WSL or Docker engine settings are changed. If a manual interruption leaves a temporary container, inspect accesslearn-piston-offline and accesslearn-piston-offline-repo before removing only those containers; never remove the package volume or start both Piston containers together.

If verified archives and official-index.txt already exist but container setup failed, add -UseVerifiedCache to the command. This rechecks all three SHA256 hashes and performs no external downloads. The repository helper uses Node 15-compatible built-in imports; if startup fails, the installer prints its container state and logs before restoring the original Piston container.

The installed official Piston Java 15 runtime uses Java source-file launching, which only supports one Java source file. Place extra non-public classes inside Main.java, or use an authorized Judge0 installation for multi-source Java. C/C++ headers and other non-compiled files are sent as base64 through the normal Piston API so the GCC wrapper leaves them intact. No compiler runtime package is modified.

On slower machines the Java source launcher may exceed the default 2 seconds of CPU time while compiling and running a valid program. The optional scripts/tune-piston-java.ps1 safely applies a bounded Java-only 5 second CPU/12 second wall limit to the existing Docker sandbox, retains the original container stopped for rollback, verifies live execution, and sets PISTON_JAVA_EXTENDED_LIMITS=1 only after success. All other language limits are unchanged. Run it in standalone Windows PowerShell from the project directory after installing npm dependencies; it changes no Windows, WSL, DNS or firewall settings.

AccessLearn-TARA local practice accounts now use %USERPROFILE%\.accesslearn-tara\classroom by default, separate from older Campus data. The old .accesslearn-681 folder is not deleted. Set ACCESSLEARN_PRACTICE_DIR only when deliberately selecting an existing compatible practice database.
