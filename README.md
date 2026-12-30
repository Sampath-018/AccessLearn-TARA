# AccessLearn Campus 9.0.0

Project 681 • Ramachandra College of Engineering

## Run on Windows

1. Stop the old demo with Ctrl+C. Before upgrading, copy **%USERPROFILE%\.accesslearn-tara\classroom** to a safe location while the demo is stopped.
2. Choose **Extract All** for AccessLearn_Campus.zip and use a fresh folder. The folder containing this file also contains package.json, package-lock.json and RUN_DEMO.cmd.
3. Use Node.js 24 with npm. Double-click **RUN_DEMO.cmd**. The first launch needs internet access to install the locked packages.
4. Choose **1** to start, **2** to create a demo administrator, or **3** to reset an existing local demo administrator password and start. Enter the original admin email. Passwords stay hidden while you type.
5. Open [the demo](http://127.0.0.1:6810/) if the browser does not open automatically. Keep the terminal open. Stop with Ctrl+C.

The demo uses the existing local practice database for the same operating system account. Startup applies the course, test and attendance changes automatically. Use test data. If you previously used PostgreSQL with npm run dev, follow [the development guide](docs/WINDOWS_IMPLEMENTATION.md) to keep using that database.

For a command-line start, open the extracted folder in File Explorer, type **cmd** in the address bar and press Enter. Run these commands there.

~~~cmd
dir package*.json
npm.cmd ci --include=dev
npm.cmd run demo
~~~

## Use the app

- **Courses** lets you search course titles and descriptions, filter by level and sort. Open the course to enrol or check whether an administrator needs to assign it. The student dashboard resumes the next unfinished lesson.
- **My workspace → Courses → Create a new course** is available to administrators. Start with a draft. Add modules, lessons and quizzes. Check the outline, then publish from the course editor.
- **Code studio** opens a separate editor. Use the explorer and file tabs, edit the starter, and choose Run. The browser runs local HTML, CSS and classic JavaScript. The console shows logs and errors. Use Save to keep a project and ZIP to download its sources. Guest saves are shared in the current browser profile. Account saves are stored separately in the database.
- **My workspace → Research bundles** lets administrators download evidence, import the supplied measurements or export recorded experiments. Offline copies are in research/bundles. See [the research protocol](research/README.md).
- **Students** creates accounts and assigns courses. **Enrolments** manages a class list and whether students may enrol themselves.
- **Attendance** generates the roster for each class. Mark verified attendance and save the register. **Reports** filters attendance and submitted tests by course, student and date.
- **Accessibility** has 27 controls and four presets. Try Quiet focus for a simpler layout without glass and decorative motion.

Read the [illustrated teaching guide](docs/ADMIN.md) for a complete example from creating a course to exporting its results. The same guide is included in IMPLEMENTATION_GUIDE.html.

## Work on the application itself

Open **AccessLearn.code-workspace** in VS Code. Use Terminal → Run Task to select a task. Install the packages before building. The demo serves compiled files, so run npm run build after frontend changes and refresh the browser. Restart the demo after server changes. For development with automatic frontend updates, configure the PostgreSQL service and run npm run dev.

Each student project ZIP has its own **Project.code-workspace**. Extract that ZIP and open the workspace file to edit the project locally. See [Code studio](docs/STUDIO.md) for limits, shortcuts and importing local files.

## Verify

Use Node.js 24, npm and Chrome, Chromium or Edge for the full local checks. Set CHROME_PATH if needed.

~~~cmd
npm.cmd run check
npm.cmd test
npm.cmd run build:all
npm.cmd run test:browser
npm.cmd run test:studio
npm.cmd run test:campus
~~~

The browser suites use a disposable in-memory database. Check [the validation notes](docs/VALIDATION.md) for coverage and limitations. Open START_HERE.html for the quick start and IMPLEMENTATION_GUIDE.html for the full guide.
