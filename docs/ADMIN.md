# Teaching guide

Sign in as an administrator and choose **My workspace**. On a small screen, use the **Menu** under your name to open the full list of sections. The examples below use fictional accounts. The installer creates no student or admin logins.

![Admin overview with shortcuts for courses, students, attendance and reports](Campus_Dashboard.png)

## Set up a course

1. Choose **Create course**. Add a title, write a description of at least ten characters and choose a level. Leave **Published** unchecked while you work.
2. For a private class, select **Restrict enrolment to students assigned by an administrator**. You can change this later from **Enrolments**. Published course titles, descriptions and outlines remain public. Keep confidential material out of those fields.
3. Choose **Create course**. In the editor, give the first module a title and position, then choose **Add module**. A module groups lessons and one optional test.
4. Choose **Add lesson**, enter a title, position and lesson text, then **Save lesson**. You can add a direct HTTPS video URL, WebVTT captions and a transcript. To include local media, put files in public/media and rebuild the app with npm.cmd run build. Enter paths such as /media/lesson.mp4 in the editor. Use media intended for public access. The media folder is public.
5. Use **Tests and quizzes** to choose the course and module. Choose **Create test** or **Edit test**. Set the test title, pass percentage and questions. Each test supports 1–30 questions, with 2–6 options and one correct answer per question. Choose **Save quiz**. For a separate test, add another module.
6. Return to **Courses → Edit course**, check **Published**, then **Save course details**. Students can access the lessons and tests once both publication and enrolment are complete.

To retire a course, uncheck **Published** and save. This preserves the class for later. Deleting a lesson or module removes its completion records. Deleting a course also removes its enrolments. Saved test answers and marked registers are retained. View records from a deleted course under **All courses**. A deleted course can no longer be selected in the register editor.

## Create accounts and assign courses

- **Students → Add student** creates a student with a full name, unique email and an initial password of 12–128 characters. Select one or more courses before choosing **Create student**. Share a unique initial password privately and ask the learner to change it in **Profile**. The app sends no invitation email.
- **Students → Edit** changes a name or email. An email change signs that student out. **Suspend** blocks access and signs the student out while preserving their records. Choose **Reactivate** to restore access.
- For an existing class, open **Enrolments**, select the course and choose **Add students**. Search by name or email, tick individual students or use **Select all shown**, then **Assign selected**. Download the class list as CSV when needed.
- **Remove** takes a student off the current course. If the course allows self-enrolment, the student can rejoin. Switch to **Restrict to assigned students** to control admission. A suspended account cannot be newly assigned.
- For one student taking several courses, open **Students → Assign courses**. Select a course and assign it, then change the course selector and repeat.

The dashboard's student count includes suspended accounts. Enrolments count course places. One learner on three courses occupies three places.

## Generate and mark a register

1. Open **Attendance**. Select the course, choose **New class**, and enter the date and a class name. Use distinct names for multiple sessions on the same date.
2. Choose **Generate register**. It copies the active students currently on the course. Everyone starts **Unmarked**. No attendance is inferred from sign-ins or lesson activity.
3. Mark each row **Present**, **Late**, **Absent** or **Excused**. You can first mark exceptions and then choose **Mark remaining present** for verified attendees. Use **Unmarked** when you are unsure. Notes are visible to the learner once the row is marked. Keep sensitive details out of notes.
4. Choose **Save attendance**. The register can now be printed or exported. Reopen a saved register to correct a mistake. If another tab saved first, reload the register and check the new values before editing again.
5. **Add new enrolments** adds students missing from the original list. Existing marks stay in place. Removing a student from the course does not rewrite old registers. To remove a duplicate session from totals, open **Register options → Void register** and confirm. This action has no undo button.

![Saved class register showing a marked class and attendance calculation](Campus_Register.png)

**How the percentage works.** Present and late count as attended. The denominator includes those two marks and absences. Excused and unmarked entries are excluded. In this example, 5 present and 1 late out of 7 counted entries gives 85.7%. A dash means there are no counted entries. Use **Class records** for the individual marks if your institution applies another rule.

## Review progress and test answers

Open **Reports** and filter by student, course or date range. Both dates are inclusive. Attendance uses the date entered for the class. Test filters use the submission date in UTC.

| View | What it shows |
|---|---|
| Summary | One row per student who appears on a matching register. With all courses selected the rate uses the combined count of sessions. |
| Class records | Individual classes, dates, marks and notes. |
| Test results | Each submitted attempt, including repeat attempts, the pass result and a review of the answers saved at submission. Editing a test leaves earlier results unchanged. |

Choose the CSV button in the relevant view or use **Print or save PDF**. Expand **Review answers** before printing if you need the details. Exports can contain names, emails, marks and notes. Store them privately. Students see their own marked records under **My attendance** and their quiz scores under **Results**.

![Summary of attendance percentages for a sample class](Campus_Reports.png)

## Personalise the interface

Use **Accessibility** in the site header. The separate **Accessibility audits** page in the admin workspace is for research. Start with **Comfortable reading**, **Low vision**, **Quiet focus** or **Keyboard navigation**. Presets change several controls together. To start over, choose **Restore defaults**.

| Group | Options |
|---|---|
| Text and spacing | Text size from 100% to 200%, reading font, line spacing, letter spacing, word spacing, bolder text, extra paragraph spacing |
| Colour and contrast | Page tint, action colour, dark mode, high contrast, grayscale, solid backgrounds |
| Keyboard and pointer | Enhanced focus, larger controls, larger pointer, underlined links, highlighted links, visible skip link |
| Reading and motion | Lesson text width, reading guide, simplified layout, reduced motion, paused background animations |
| Audio and video | Read-aloud speed, captions when provided, expanded transcripts |

Changes apply immediately. Signed-in users should choose **Save to account**. Guest preferences stay in the current browser. The device's reduced-motion setting takes priority. Read-aloud depends on available browser speech services. The reading guide follows the pointer or keyboard focus. Escape hides it until it moves again.

![Personalisation page with four presets and individual preference controls](Campus_Accessibility.png)

## Check a class before sharing it

Use a separate browser profile for a test student. Verify that a restricted course needs an assignment, the first lesson opens, the test submits and the student can see only their own marked classes. Reopen the register as the administrator and confirm that saving a correction updates the student's view after a refresh.

The practice launcher runs on the local machine. Students on other devices need an appropriately deployed server. See the deployment section before using real records.
