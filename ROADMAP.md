# Taskify roadmap

The browser planner is available as a local preview. These are planned checks and features. Dates will follow once the work has been tested.

## Next

- **Local assistant.** Expand checks for Polish name forms, indirect references, overnight changes and interruptions spanning several days. Measure cold starts on lower-memory computers. See the [local readiness review](docs/local-readiness.md).

- **Planning suggestions.** Let users say why they postponed a task, dismiss a suggestion and change how often Tasky offers help. Check that a refusal is respected in later conversations.
- **Memory quality.** Extend the synthetic conversation audit with independent examples of indirect corrections, multiple preferences in one sentence and additional languages. Check the review interval against user feedback.
- **Reliability.** Investigate intermittent provider errors using fictional conversations. Keep a failed proposal out of the calendar and give the user a clear way to continue.

## Before a hosted pilot

- **Accounts and synchronisation.** Test edits from two devices, offline changes, conflict recovery, account deletion and restoring a backup.
- **Reminders and email.** Verify SMTP delivery with a real provider once configured. Test background notifications on physical phones and record what happens after a reboot. Local checks cover SMTP on loopback and an Android emulator.
- **Calendar and alarms.** Confirm calendar updates on physical devices. Show when the user still needs to confirm a system alarm.
- **Privacy and security.** Review access controls, secrets, backups and provider consent before using real accounts on a public server.
- **Operating costs.** Measure storage, delivery and model usage for a small pilot before deciding how many accounts to invite.

## Later

- Test the service under a larger synthetic workload.
- Connect aggregate usage figures to the DevDul portfolio after reviewing what the public can infer from small counts.
- Evaluate the phone experiments alongside the browser version. Keep the main planner usable without installing an app.
