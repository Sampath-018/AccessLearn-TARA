# Code studio

Open Code studio in the navigation bar or launch it in a new tab from a lesson. On phones the file explorer starts collapsed. Use the panel button to open it.

## Try a change

1. Select New → Accessible counter. Open app.js and change total + 1 to total + 2.
2. Select Run. Click Add one in the preview. The number changes by two and the console prints the updated count.
3. Edit style.css to change the button colour. Run again for a fresh preview.
4. Choose a project name and select Save. Reopening a saved project requires a deliberate Run before it executes. Select a different project from the saved projects menu or choose New to start over.
5. Use ZIP to download the current source, including any edits since your last save.

Use New to start a quiz or a blank web page. Use the upload icon to select index.html and the related source files together. Extract downloaded ZIPs first. Select the source files without Project.code-workspace. Imported projects start unsaved. Keep a backup before clearing browser storage or deleting a saved project.

## Editing

| Action | Shortcut or control |
|---|---|
| Save | Ctrl+S or Command+S |
| Run | Ctrl+Enter or Command+Enter |
| Search current file | Ctrl+F or Command+F in the editor |
| Undo | Ctrl+Z or Command+Z |
| Leave the editor using the keyboard | Tab or Shift+Tab |
| Close the search panel or the guide | Escape |
| Create a file | File plus button beside Explorer |
| Rename or remove a file | Select a file other than index.html in Explorer |
| Pause execution | Stop removes the preview. Run starts a fresh one. |

## Scope and storage

A project consists of up to 20 flat UTF-8 text files with a total serialized size up to 256 KiB. Start with index.html. HTML, CSS, JavaScript, JSON, Markdown and text are editable. Update the references in index.html yourself when you rename files. Use local relative filenames such as style.css and app.js. The preview loads local styles and classic scripts from the entry page after parsing the document. It does not implement a full web server, npm packages, ES module resolution, other page navigation, a terminal or a backend runtime.

Guests share browser storage on this origin. Clearing site data removes those saves. Use an account on a shared device and keep sensitive data outside projects. Signed-in users can keep up to 50 projects per account. If two tabs edit the same saved project, the server rejects a stale save. Download a ZIP of your edits before reloading the latest copy.

The browser renders previews in a sandboxed iframe. Source code is stored as text and only runs in the browser. Run code you trust. Expensive loops can still slow or hang a tab. Never enter credentials or secrets in project code. Use a local development environment for Node.js, Python, terminal commands and other runtimes.

## Full application workspace

Open AccessLearn.code-workspace in desktop VS Code. The root folder contains src for React, server for Express, database/migrations for PostgreSQL, shared for validation and metrics, scripts for local tasks and research for reports. No task starts automatically. Use Terminal → Run Task to start a chosen task. The browser editor cannot modify the application source or the files on your computer.
