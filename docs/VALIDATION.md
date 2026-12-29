# Campus 9.0.0 verification · 21 December 2026

These tests used temporary accounts and databases. The screenshots show a fictional class. Your Windows user profile and PostgreSQL database were never opened during this verification.

## Results

| Area | What was checked |
|---|---|
| Application | 49 of 49 Node tests passed on Node.js 24.24.0. These cover course and account management, enrolment, attendance calculations, stale writes, invalid edits, permissions, preferences, quiz scoring, projects and research. |
| Four production builds | Vite built the baseline, optimized and two React profiling variants. The larger editor and audit chunks trigger size warnings. The optimized app loads the editor and audit engine on demand. |
| Upgrade | A disposable Studio 8.2.0 practice store retained a draft course, an enrolment, an existing student session and a quiz result after administrator recovery and a Campus restart. The original quiz was linked to the correct course in Reports. Old administrator sessions and the previous password were rejected. Invalid recovery inputs and attempts to open an active store were rejected. |
| PostgreSQL | PostgreSQL 17.12 passed migration and readiness checks. A real Express server tested sign-in, completion, an attempted quiz, preferences, a saved code project, student creation, course restriction, two register entries and filtered reporting across restarts. The ten Lighthouse reports reproduced their saved medians and ranges. |
| Learning | Chromium 158.0.8127.0 on Linux exercised keyboard navigation, focus, authentication, lessons, quizzes, saved preferences, administrator content creation and research measurement recording. |
| Teaching | A separate browser suite created a test, created two students, assigned them separately and restricted the class. It generated a register, saved late and present marks, exported and reopened the class, then submitted a test as one student. The administrator reviewed the answer and downloaded the class list, register and all three report CSVs. |
| Code studio | The browser edited and ran JavaScript, checked preview isolation and console messages, stopped a run, used the explorer, searched files and imported local sources. It tested guest and account saves, reopening, deletion, project switching and the exported source ZIP. |
| Research bundles | The browser opened all four archives, imported the reference runs twice, verified that duplicates were skipped and checked the exported medians and ranges. |
| Reflow | The primary workflow recorded 16 checks at 320 CSS pixels, including 12 at 200% text and extra spacing. The Campus suite checked eight page states at 320, 390, 768, 1024 and 1366 pixels and two student states at 200% text at three widths. There was no detected page-width overflow. Wide report tables can scroll within their own regions. |
| Automated accessibility | Zero axe rule violations were reported in 27 sampled states. The 18 general states, one editor state and eight Campus states are recorded separately. In 26 states axe could not fully assess colour contrast. The incomplete findings are preserved for review. |
| Profiling | One React Profiler recording per profiling build captured navigation from Home to Courses. This verifies recording functionality only. |

## Contrast review

The first home page scan flagged the Code studio link in the practice panel as too small. Its target was enlarged and the check passed on the rebuilt application.

A supplementary spot check compared computed foreground colours against the rendered background at the centre of visible text lines, with the text temporarily transparent. The check covered Home, Courses, the administrator dashboard, the new register form and Accessibility at 1366 × 940 pixels. The four settings were default, dark, high contrast and a simplified solid-background mode. All 840 samples met the screening thresholds of 4.5 for ordinary text and 3 for larger text. This sampling misses some controls, offscreen content, different positions on gradients and animation frames. It does not close the incomplete axe checks.

## Limits

The results apply to the sampled states, browser and machine. The editor scan excludes learner-supplied content. The main axe workflow excludes the research diagnostics panel. Screen reader use, individual colour combinations, physical touchscreens, browser voices and real devices still need human evaluation. The checks cannot establish WCAG conformance. The manual worksheet starts unfilled.

Testing ran on Linux. The Windows batch wrappers and desktop VS Code interface were reviewed as files. The underlying Node commands ran in the test environment. No production deployment or test with the user's live data was performed. For larger cohorts, test concurrent staff access and report volume under the expected load.

Open research/Findings.html for the catalogue results, including metrics that did not improve. The raw reports are under research/evidence. A copy of each build identifier is in the Lighthouse folder.
