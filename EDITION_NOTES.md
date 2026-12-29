# AccessLearn Campus 9.0.0

This is edition 9 of Project 681. It retains the separate Code studio and research tools from Studio 8.2.0. Open START_HERE.html after extracting the ZIP. The illustrated teaching guide is inside IMPLEMENTATION_GUIDE.html.

The new 009_campus.sql migration adds course access rules, attendance and a course reference for test submissions. Existing migrations 003–008 are unchanged. Previous test attempts are linked where the original quiz and module still exist. Earlier attempts with a deleted source test can remain unlinked.

Stop the previous demo with Ctrl+C and back up the whole classroom folder before the first launch. The demo reuses the current operating system account's practice database and upgrades it automatically. A separate PostgreSQL installation uses your private .env and requires an explicit database upgrade. Keep the previous project and its matching backup together for rollback.

Choose option 3 in RUN_DEMO.cmd to reset an existing local demo administrator password. The new ZIP contains no default password and cannot change your hosted administrator login.
