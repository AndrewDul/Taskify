# Taskify roadmap

The browser planner is available as a local preview. These are planned checks and features. Dates will follow once the work has been tested.

## Next

- **Complex requests.** Test switching between several partially completed plans and returning to a particular draft. Add dates before task names, recurring exclusions and mixed fixed and flexible appointments. Check coverage of every clause in the draft.
- **Localisation.** Review the thirteen machine-assisted catalogues with native speakers, especially permission prompts and reminders. Test regional dates, text expansion and right-to-left navigation separately from voice commands.

- **Local assistant.** Expand Polish inflection coverage beyond the current examples. Test overnight interruptions and longer absences. Measure cold starts on lower-memory computers. See the [local readiness review](docs/local-readiness.md).

- **Planning suggestions.** Extend the overdue work planner to accept different windows for each day, plus alternative arrangements if the first ordering fails. Let users explain why they postponed a task. Check the usefulness of optional timing preferences over several weeks, including simultaneous offers on two devices.
- **Memory quality.** Extend the synthetic conversation audit with independent examples of indirect corrections, multiple preferences in one sentence and additional languages. Check the review interval against user feedback.
- **Reliability.** Investigate intermittent provider errors using fictional conversations. Keep a failed proposal out of the calendar and give the user a clear way to continue.

## Before a hosted pilot

- **Local conversation.** Review open dialogue samples with human readers. Measure how often short answers respect the requested length and how reliably a new constraint changes the next reply.
- **Language coverage.** Review the source inventory against the rendered forms. Translate remaining English-only workspace strings and check assistive labels for each supported locale.
- **Large plans.** Measure sustained scrolling through every row and recovery from real device storage pressure. The synthetic quota test cannot reproduce all browser storage policies.
- **Interface.** Repeat the [layout measurements](docs/ux-audit.md) on physical phones and desktops. Check long translated labels, enlarged fonts, a real keyboard and frame timing with hardware acceleration.

- **Accounts and synchronisation.** Test edits from two devices, offline changes, conflict recovery, account deletion and restoring a backup.
- **Reminders and email.** Verify SMTP delivery with a real provider once configured. Test background notifications on physical phones and record what happens after a reboot. Local checks cover SMTP on loopback and an Android emulator.
- **Calendar and alarms.** Confirm calendar updates on physical devices. Show when the user still needs to confirm a system alarm.
- **Privacy and security.** Review access controls, secrets, backups and provider consent before using real accounts on a public server.
- **Operating costs.** Measure storage, delivery and model usage for a small pilot before deciding how many accounts to invite.

## Later

- Test the service under a larger synthetic workload.
- Connect aggregate usage figures to the DevDul portfolio after reviewing what the public can infer from small counts.
- Evaluate the phone experiments alongside the browser version. Keep the main planner usable without installing an app.
