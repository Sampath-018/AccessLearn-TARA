# AccessLearn Campus research protocol

## Use the packaged reports

These are measurements from a disposable installation of this Campus release. The catalogue benchmarks use the bundled courses. The Campus teaching checks create a temporary course and fictional students. They contain no results from your computer. Open Findings.html for a readable summary and ranges. The original structured reports are under research/evidence, with downloadable copies under research/bundles.

| Archive | Contents |
|---|---|
| AccessLearn_Accessibility.zip | axe results, workflow checks and reflow summary |
| AccessLearn_Performance.zip | Five baseline and five optimized mobile Lighthouse reports, metrics CSV, summary and build identifiers |
| AccessLearn_React_Profiler.zip | Two React navigation recordings |
| AccessLearn_Research.zip | All three sets, validation notes, build sizes and an unfilled manual review worksheet |

Sign in as an administrator. Open My workspace → Research bundles. Download a set or choose Import 10 reference runs to copy the packaged catalogue measurements to the research database. The import skips duplicates. The new experiment is called **AccessLearn Campus reference**. Compare runs groups like-for-like samples and shows medians, ranges and the count behind each value. If the same report has already been recorded under a different experiment it stays there.

To export recorded work, enter the exact experiment name or leave the field empty. The ZIP includes runs.json, metrics.csv and comparison.json. Review free text and URLs for personal information before sharing an export. Keep the original measured reports alongside the export. The app limits a single export to 1,000 recent matching runs.

## Reproduce the local catalogue experiment

Open a terminal in the extracted project root. This optional runner requires Node.js 22.19 or newer, Chrome or Edge, and the additional locked packages under research/tools. Use the root dependencies installed for the app first.

```cmd
npm.cmd run build:all
npm.cmd run test:browser
npm.cmd run test:studio
npm.cmd run test:campus
npm.cmd ci --prefix research/tools
npm.cmd run measure
```

If the browser is in another location, set the full path first. For example, use `set "CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe"` in Command Prompt if that file exists.

Each run writes a new timestamped folder in research/output. The browser checks and the Lighthouse runner use a fresh in-memory PGlite database. They never use the normal practice directory or the configured PostgreSQL server. The measurement runner alternates baseline and optimized production pages on the same loopback origin, starts a fresh headless browser per navigation, and checks that three course cards render. It records errors separately. For a pilot only, `npm.cmd run measure -- 1` collects one pair.

For an alternative manual import in a clean database, use the raw JSON files under research/evidence/lighthouse. Choose Performance, then Import a JSON file. Import the files named 01-baseline.json through 05-optimized.json individually. Select the stage in the filename. Use the experiment and conditions values in summary.json without changing them. The page should be /courses. Confirm the comparison shows five samples in each group. Do not import summary.json as a Lighthouse report.

The instrumented profile runs are functional checks on a different build type. They have one run per variant. Keep those files separate from the ten Lighthouse navigations and from any study of real users.

## Research question

How does loading the measurement pages and audit engine on demand affect the public course catalogue? Assess accessibility separately using documented tasks.

Keep claims narrower than the evidence. Redux centralizes accessibility-related state; it does not create WCAG conformance automatically.

## Matched builds for manual PostgreSQL runs

The baseline and optimized builds use the same source, database schema, content and features.
Baseline imports the original audit engine and measurement pages eagerly. Both variants defer Code studio and the research downloads page until opened.
Optimized uses a separate research route chunk and loads axe only when requested.
Both support the same accessibility controls; neither introduces fake delays.

Complete the PostgreSQL setup and pass npm.cmd run db:check. Use the following commands in the extracted Campus folder.

~~~cmd
npm.cmd ci
npm.cmd run build:baseline
npm.cmd run build
~~~

Serve BASELINE (stop any dev command first):

~~~cmd
set STATIC_DIR=dist-baseline
npm.cmd start
~~~

Open http://localhost:3001. Keep NODE_ENV=development for this local HTTP test; the frontend itself is a production bundle.

Stop with Ctrl+C, then serve OPTIMIZED:

~~~cmd
set STATIC_DIR=dist
npm.cmd start
~~~

Use the SAME port, origin, content, browser, account, route, task, viewport, device, network/CPU throttle and cache policy. Alternate stage order when practical to reduce systematic drift. Do not compare a dev server with a production build.

The optimized build shifts optional download cost to first use of the research tools; it does not eliminate that cost. Measure both the initial course task and first-use audit task if discussing this trade-off. No image compression, battery reduction or significant speedup is claimed without measurements.

## Test-condition template

Use an exact repeatable string, such as:

~~~text
Device=<actual>; OS=<actual>; browser=<actual version>; tool=<actual version>; viewport=<actual CSS width x height>; network=<profile>; CPU=<profile>; cache=<cold/warm>; role=<public/student/admin>; dataset=<seed revision>; task=<exact steps>; buildType=<production or profiling>
~~~

Replace every placeholder with real values. Use identical condition text for matching runs, except stage is recorded in its own field. Put build variant in the stage field, not in the condition string.

## Initial run plan

- Choose a public route such as /courses for reproducible Lighthouse navigation runs.
- Use a test account and scripted task for protected student routes; ensure the audit observes the authenticated route rather than a login page.
- Collect at least five valid runs per stage; retain all raw results and report variability. This is an initial repeatability rule, not a statistical power guarantee.
- Record warmed/cold-cache runs as DIFFERENT groups.
- Use repeated measurements of the SAME task; do not mix a home-page navigation with a lesson completion interaction.
- Record route states (menu open, validation error, quiz answered, enlarged text) for accessibility checks.
- Run a full manual WCAG 2.2 evaluation if you intend to make a conformance claim. The included ten-item checklist is only a starter task checklist.

## Lighthouse

1. Open the target production-bundle route.
2. In Chrome DevTools, open Lighthouse, choose a documented device/profile and the performance/accessibility categories.
3. Run the audit and export JSON.
4. Admin → Performance → import JSON.
5. Enter experiment, stage, matching conditions and the correct pathname.
6. The server extracts actual category scores and available LCP, FCP, TBT, CLS, transferred bytes and JavaScript boot-up audit values. It rejects runtime-error reports and pathname mismatches.
7. Keep the original report as evidence. Report unavailable metrics as unavailable, not zero.

A Lighthouse navigation score does not provide a real user INP measurement or direct energy measurement. Manual accessibility checks do not contribute to the Lighthouse accessibility score.

## Axe

Open the page/state under evaluation and expand Research tools. Enter experiment/conditions, then Run axe and export JSON.

The scan covers the rendered document, excluding the Research tools panel itself, for the configured WCAG A/AA tags. It records rule-level violations and incomplete rules. Counts are not percentages and are not counts of unique affected users.

For student states, export while signed in as the student, then sign in as admin to import the JSON. Do not claim an admin-page scan covered protected student lessons.

## Manual checks

Admin → Accessibility audits → Start manual checklist. Actually perform each task with keyboard, zoom/reflow and screen readers; enter evidence. Untested remains untested.

Record the specific criterion, affected route/state, assistive technology, observed behavior and corrective action. I want you to keep your own screenshots or recordings in a separate evidence folder and show how they support each finding.

## React profiling

Production React ordinarily disables Profiler measurements. Both variants have explicit profiling builds:

~~~cmd
npm.cmd run build:baseline-profile
npm.cmd run build:profile
~~~

For baseline:

~~~cmd
set STATIC_DIR=dist-baseline-profile
npm.cmd start
~~~

For optimized:

~~~cmd
set STATIC_DIR=dist-profile
npm.cmd start
~~~

Stop one before starting the other. Open Research tools, enter experiment/conditions, reset the profiling buffer, perform the SAME task, then export React profiling.

The export sums actualDuration for commits within the wrapped application route tree and includes the raw commit records. It is React render work, not total browser CPU time, battery drain or a Lighthouse score. Capture starts when the app loads and stops accumulating after 10,000 commits. Keep the measurement task shorter than that cap.

Compare profiling builds only with profiling builds; their instrumentation overhead differs from ordinary production builds. Run Lighthouse on the ordinary production bundles.

## Web Vitals field samples

Collection is opt-in, off by default and only available to signed-in visitors. It sends LCP, CLS, INP, FCP and TTFB when supported and emitted by web-vitals. Not all visits produce every metric.

These metrics describe a document navigation, not soft-navigation route timing. The app associates them with the pathname at which collection is enabled. Field medians/p75 over the last 30 days are descriptive observations, not controlled experiment groups.

## WebPageTest

Use WebPageTest to test a safely reachable deployment of the app. A public remote test service cannot access your computer's localhost.

Do not disable authentication or publish credentials just to run a test. For public experiments, start with the public course catalogue. For protected scenarios, use an approved private test setup with a disposable account and appropriate credential controls.

We will run the WebPageTest job separately and enter its measured values using the normalized AccessLearn JSON format. Copy values from one identified run/view and keep its original report. The importer does not parse every provider report variant automatically. Do not enter made-up example numbers.

Supported fields: lcp_ms, fcp_ms, tbt_ms, cls, transfer_bytes and script_ms. Keep units consistent; convert seconds to milliseconds when necessary. If you enter a provider-reported median instead of one raw run, identify it as aggregated input and do not count it as several independent observations.

## Normalized run JSON

Create a JSON file with these keys; replace placeholders with actual values and add ONLY measured numeric metrics. The empty metrics object deliberately cannot be imported.

~~~json
{
  "tool": "webpagetest",
  "stage": "baseline",
  "experiment": "REPLACE_WITH_EXPERIMENT",
  "page": "/courses",
  "conditions": "REPLACE_WITH_ACTUAL_TEST_CONDITIONS",
  "measured_at": "REPLACE_WITH_ISO_UTC_TIMESTAMP",
  "metrics": {},
  "details": {
    "report_id": "REPLACE_WITH_ORIGINAL_REPORT_ID",
    "view": "firstView",
    "run": "REPLACE_WITH_RUN_NUMBER"
  }
}
~~~

Supported tool names: lighthouse, axe, manual, webpagetest, profiler, battery.
Axe/profiler exports already use this envelope. Lighthouse uses its own exported JSON and is normalized by the import UI/server. Files must remain under the UI's 1.8 MB limit; retain larger raw evidence separately.

## Direct battery measurements

Never infer energy savings from Lighthouse score, JavaScript duration or transferred bytes alone.

Only use tool=battery when a real experiment has measured energy_mwh or battery_drop_percent. Add details.measurement_method describing the instrument, device, duration and control procedure. A battery level percentage is coarse, device-dependent and is not interchangeable with energy in mWh.

Control screen brightness, battery health, background applications, radio/network conditions, charge range and task duration. If reliable direct measurement is unavailable, report resource-use proxies and label the battery claim untested.

## Comparison and publication

Campus groups by exact experiment + tool + page + conditions.
Identical imported measurements are rejected even if the stage is relabelled. Collect a genuinely new run instead of importing one file repeatedly to increase the sample count.
For each metric it reports sample counts, median, min/max, optimized-minus-baseline difference and direction-aware relative improvement. Missing groups produce blanks; a zero baseline produces no relative percentage.

Do not interpret these descriptive summaries as statistical significance. If we need inferential claims, I want us to agree on the study design, adequate sample size and statistical method before collecting the publication dataset.

Export raw JSON/CSV, keep original Lighthouse/WebPageTest reports and manual notes, and describe null or negative results honestly. Escape protection is applied to CSV text beginning with spreadsheet-formula characters.

## Evidence to retain

- Source edition and exact dependency lockfile.
- Date/time, device and environment.
- Build type, stage, page/state and complete task.
- Every raw run and any predeclared exclusion reason.
- Automated report JSON and manual criterion evidence.
- Performance summary and variability.
- Energy instrument/method, only if directly measured.
- Limitations and data-retention decisions.

Official references:
- [Vite production builds](https://vite.dev/guide/build.html)
- [W3C evaluation overview](https://www.w3.org/WAI/test-evaluate/)
- [Lighthouse accessibility scoring](https://developer.chrome.com/docs/lighthouse/accessibility/scoring)
- [Web Vitals library](https://github.com/GoogleChrome/web-vitals)
- [React Profiler](https://react.dev/reference/react/Profiler)


## Rebuilding the reference downloads

Keep an untouched copy of the release ZIP. Run the browser checks and Lighthouse runner first. In a working copy, copy the contents of the successful timestamped browser folder into research/evidence/browser and the matching Lighthouse folder into research/evidence/lighthouse. Also copy axe-studio.json from the studio output and all axe-campus-*.json files from the campus output into research/evidence/browser. Avoid mixing runs from different builds. Update docs/VALIDATION.md and docs/BUILD_REPORT.json for your build. Run npm.cmd run research:bundle to regenerate the four downloads and manifest. This command reads the staged reports only. The admin export is the separate option for your own database records.
