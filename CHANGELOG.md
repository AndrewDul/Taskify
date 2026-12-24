# Taskify change history

## December 2026 · Local preview

Taskify now combines the daily planner and Tasky in a browser workspace. This entry covers the development preview. The older hosted demo has a separate release cycle.

### Confirming what really happened

- Read the stored plan again after each approval and write the confirmation from it. Tasky names every completed, added and removed entry, and says when a new entry has no reminder.
- Save a draft completely or not at all, and carry out one approval once, also after two quick clicks or a lost connection.
- Tell a saved reminder from a scheduled one. Later alerts no longer stop after a push that never arrived.
- Read answers with lost brackets or internal marks, answer plain conversation directly, and refuse a cut or ambiguous answer as a whole. See [checked results](docs/answer-replay.md).
- Name a part of the message that got no action, question or explanation.
- Compare each wish with the real result. A goal cannot become a task, a reminder needs an active alert, and a wrong hour, day, amount or entry is left out of the draft.
- Leave out every change without a wish. Removing one entry can no longer remove a day, another entry or a group, and a retry cannot drop a wish.
- Accept an hour, a day or an amount as a reason for one change only. A wish in words that you never wrote counts for nothing, and an idea added to a plan is pointed out.
- Prepare a comparison with native tools. It stays switched off, and the present format does not change. See [the comparison](docs/answer-formats.md).
- Open only the view, theme and language that were named. Name every result after a save, also amounts, notes, groups and settings.
- Let only the app report results. Check every field of the stored plan against the approved draft.

### Handling several requests in one message

- Ask for several things at once, such as closing the calendar and changing the theme, in any order. Tasky checks the whole list before anything happens.
- Correct a draft without losing the rest of it. Tasky keeps omitted fields and private reminders, names entries that leave the draft and shows its open question beside the buttons.
- Keep a day plan when one part needs an answer. A repeated wake-up, a past alarm or a reminder without an hour no longer blocks the other entries. A draft can combine a private reminder with ordinary tasks.
- Move a whole day with exceptions, split work into sessions before a deadline, change a project deadline and edit one payment of a repeating bill from chat. See [all operations](docs/chat-operations.md).
- Send busy times without titles, and keep money, goals, draft names and unrelated notes out of ordinary chat requests. Tasky asks for monthly totals or goals only when a question needs them, and single expenses stay in Taskify. The app asks for new consent first.
- Point out an entry chosen from an incomplete name, leave entries that have already started when a day moves, and report a save only when the plan has changed.
- Replace a saved fact in one step, and stop using earlier messages after a note is forgotten.
- Follow the language of the conversation in app messages. Translate common draft notes in all interface languages.
- Fix the hidden menu icon and selected weekday in the light theme, the evening card on narrow phones, and Health entries that were labelled private in a draft.

### Showing the local preview

I added an English screenshot tour, documented the model and memory paths and wrote up fifteen engineering problems with their checks and limitations. I included the cases where the local planner and the cloud model still behave differently.

### Playing with Tasky

- Give Tasky a heart, a sweet, a flower or a balloon. Ask for a kiss or a walk, or drag the bear along the top of the chat panel.
- Tasky walks at full size, lands on the send button, jumps to the last visible shortcut and crosses the buttons towards Today. The buttons give slightly under each paw. After a walk or a flower delivery, Tasky turns to face the panel, climbs with his back to you and turns around on the rim before walking home.
- Automatic walks are spaced randomly between five and twenty minutes. You can still type and click during a walk. Reduced motion keeps gift reactions still and disables walks and flights.
- Tasky waves for a sweet, blows kisses for a heart and carries a flower back to you. Balloons alternate between a short lift and a drifting flight to the top of the chat.
- The chat scrolls without a visible scrollbar. Quick actions use compact icons when space runs short. The rescheduling shortcut has left the bear menu.

### Sending chat messages to GPT-OSS first

- Request new consent before sending every message to Cloudflare, including guest messages. Keep offline tools available when cloud chat is switched off.
- Let the model choose views and proposed changes. Check actions against the current plan before review and keep failed messages available for retry.
- Add live conversation checks, a browser runner and deterministic coverage for account boundaries, guest consent, draft handling and application controls. See [results and known limitations](docs/cloud-chat.md).

### Reviewing conflicts and using the planner from chat

- A day draft can reuse a matching wake-up and highlight overlapping bookings. Calendar shows the pending entries separately until approval.
- Navigate dates, filter views and use labelled buttons and form fields from chat. Enter in an empty composer approves an ordinary proposal. Escape discards it.
- Route monthly budget changes, savings targets and entries for named groups to the relevant parts of the planner. A near match on group removal only suggests a name.
- Check calendar persistence, keyboard approvals, form controls and group assignments on synthetic plans in Chromium.

### Planning around travel and managing goals

Tasky now links a journey to the start of an appointment and can ask about an ambiguous bedtime. Eligible requests with an empty day outline get another attempt with a connected local model. Calendar commands distinguish opening from closing before spelling correction. Goal drafts can use Personal by default. Removing a group through chat requires an exact name and confirmation, and moves its entries to Personal.

### Following the whole day in chat

Tasky can keep a sequence of activities together while asking about an ambiguous hour or a change of day in Polish. The saved reply lists the entries. Users can ask about missing activities, return to chat from a workspace view and review a day's tasks before removing them.

### Reviewing a plan across several turns

- Correct one list entry, swap two tasks or change one day's availability while answering a deadline question.
- Ask Tasky to open the calendar, review a move and check the budget in one message. Check the proposed change before saving.
- Let a connected model extract unfamiliar planning requests. The planner checks the proposed details against the message and current calendar.
- Find older notes beyond the first search page and review spelling suggestions alongside dated history.
- Compare browser builds using the [synthetic dialogue checks](docs/dialogue-comparison.md).

### Staying in the conversation

- Keep a multi-day draft while inspecting it, ask for waking hours for a daily list and discard pending questions when clearing chat.
- Keep the input and scrollable replies beside command-opened pages. Select Tasky to minimise the conversation. Saving a task in the calendar selects its day.
- Repair common typing errors in commands and suggest a single close group name for review. A clear Polish or English command sets the language even when the title resembles a foreign word.
- Reschedule missed one-off tasks across several days. Read linked project dates from current entries and review a personal definition before storing it.

### Independent deadlines and translated workspaces

- Tasky can ask which date belongs to a particular deadline, adjust one day’s hours and explain the order of preparation. Explicitly blocked hours trigger a clarification.
- A question about time spent is less likely to trigger a budget response. Contradictory or temporary preferences do not become lasting notes through the preference shortcut.
- Added thirteen interface languages, including Simplified Chinese, alongside English and Polish. The welcome screen, browser title, form controls and common notices use local catalogues. Native review is pending.
- Browser checks cover approval, reload, named deadline recall, language switching and discarding translated edits.

### Planning several days in one conversation

- Separate purchases from time estimates and calendar dates. Recognise several days of work, study, deadlines and breaks in a single Polish or English request.
- Ask about competing dates, rebuild a draft around existing commitments and suggest shorter sessions if the original blocks do not fit.
- Review changes to personal likes and dislikes, recall confirmed preferences after a restart and check assessments against the current calendar.
- Choose a Polish or English workspace independently of the conversation language. Preserve stored group names and option values.

### Everyday conversation and large plans

- Clarify an ambiguous relative, recognise common Polish interest forms and follow a change of language or subject. Repair selected typos in commands and questions while preserving the original message.
- Reuse recently checked notes within one plan. Refresh the results when notes or dates change. Respect requests to leave memory out of personal fact and relationship replies.
- Keep long search results and task lists responsive by rendering them in batches. Searching without Polish accent marks finds matching titles, groups and notes.
- Reduce repeated glass effects when opening desktop settings and moving the sidebar. Localise more Polish chat messages, including speech errors and budget previews.

### Touch controls and personal history

- Give task controls more room and keep the layout save button in reach while scrolling. Move the desktop chat shortcut to the toolbar and reuse the glass backdrop when opening settings.
- Review a change of home or job, ask about earlier entries and follow up on a relative’s interests. Keep names in short Polish and English edits.
- Exercise a fictional leap year of bills, savings, study, reminders and moves, reloading the guest plan each month.

### Conversation and everyday organisation

- Review several supported personal facts together. Resolve conflicting statements and correct a recently recalled goal or habit.
- Check the day across tasks, study, goals and bills. Ask for a draft that accounts for the latest check-in and fixed commitments.
- Handle unaccented Polish writing requests, short follow-ups, literal corrections and book titles more reliably in local chat.
- Pause the bear and background signals behind open dialogs. Measure touch targets, spacing, coverage, scrolling and frame intervals in Chromium.
- Validate linked entries during guest recovery and avoid filling storage with duplicate backups on repeated failed attempts.

### Everyday planning and personal context

- Ask about an approved goal, habit or family relationship, then ask what came before it or where the answer came from. Exact word corrections preserve the rest of a short local reply.
- Choose when Tasky offers help or opt into timing based on recent approvals and refusals. Reset the feedback from chat.
- Record separate outward and return times for events. Multi-day planning now tries alternative gaps when an early choice blocks a longer task.
- Count breaks around appointments when showing free time. After nine in the evening the briefing looks ahead to midnight.
- Refresh idle tabs after changes without replacing active drafts. Keep a draft intact when editing its duration or entering a new message.
- Reuse unchanged Android reminders and preserve local time after a time zone change.

### Local conversation, personal history and planning

- Optional Bielik handles Polish conversation alongside Qwen. See the [local guide](docs/local-assistant.md).
- Dated memories separate event dates from approval dates. Earlier preferences and project decisions require opt-in.
- Tasky can offer help with overdue work in a quiet moment and wait for confirmation.
- Suggested schedules allow for travel, rest, energy and task order.
- Mobile drafts dismiss the keyboard. Foreground reminders catch up after brief interruptions and Android discards superseded alarms.

### Everyday Polish and planning across days

- Tasky understands common Polish commands with missing accents, spoken hours and fractional durations. Switching from a chat to a request now opens the draft.
- Ask how people and projects are connected and review the approved notes behind an answer.
- A lost day can be rescheduled across several days with one confirmation.
- The browser caches unchanged scripts and receives smaller, compressed files. The standalone edition still works offline.
- A delayed email failure no longer invalidates a more recent verification request.

### Local conversations and changes of plan

- Tasky can use a selected local Qwen model for conversation and check proposed entries before showing a draft. A plan change or sign-out invalidates a pending account reply.
- Confirmed notes connect people, interests, projects and calendar entries. Removing a note breaks its connection.
- Planning patterns can include accepted and declined draft times with permission. Ask what Tasky has learnt to review a possible preference.
- Unexpected commitments can move flexible tasks in one draft. Fixed appointments stay put.

### Conversation and long-term memory

- Tasky can ask about missing times, carry a date across a spoken list and correct several entries in a single draft. Follow-up questions can change the day or find another gap.
- Approved notes can be checked for age and contradictions. Ask where a fact came from or update it after signing in again.
- Day plans allow for deadlines, effort and rest. New study or work blocks can include breaks.
- Tasky can use a friendly, neutral or more direct tone and respond to progress using the existing bear animations.

### Local reminder delivery

- Added optional account email reminders with address verification, a private notification body, bounded retries and a local SMTP test receiver.
- Added task selection, corrections, multi-part requests, weekly comparisons and optional planning warnings in the briefing and reminder list.

### Local semantic memory

- Added multilingual search by meaning in chat and Memory. Account searches can use an optional local model. Exact project decisions stay separate.

### Reminders

- Added private daily reminders in Polish and English chat. Tasky accepts time windows, asks before saving a schedule and keeps optional labels off the lock screen.
- Added an optional ringing alarm request in the phone apps and instructions for setting a separate alarm when needed.

### Memory and feedback

- Added local search across notes, projects and open topics, plus feedback on upcoming tasks and study sessions. Confirmed study lengths can be reused for the same subject.
- Added optional daily check-ins with a choice of temporary responses or saved history and calendar summaries in Insights.
- Added progress summaries and reviewed savings transfers in chat.

### Goals and areas

- Added completion and reopening for non-financial goals, group goals and task links through chat, and chat commands to reorder areas.
- Kept the original area when renaming a default group and applied subject preferences to single study sessions.

### Planning

- Kept completed sessions and actual study minutes together when correcting dates, including calendar moves and undo.
- Checked overnight availability and recurring conflicts across the planner, Tasky and the editor. Kept simultaneous alerts separate and checked new reminder dates on save.

- Protected guest and account saves across tabs, kept conflicting edits available for review and added recovery for unreadable guest plans.
- Taught Tasky to read time ranges and combined hours and minutes in Polish and English, update draft lengths and show the finish time before approval.

- Added English and Polish commands, draft changes and follow-up questions.
- Added recurring reminders, study sessions, projects, shopping, spending and calendar export.
- Added separate hours and minutes, quick duration choices and a live finish time. Existing plans still store durations in minutes.
- Added an optional local account server and separate experiments for Android and iPhone.

### Workspace and money

- Organised the sidebar into areas and subgroups. Added local chat controls for navigation, help and theme changes.

- Added monthly budget history, bill exceptions, changes to future rates and a dated savings ledger. Goals can be linked to tasks in several groups.

- Protected paid bills, checked currencies and amounts, and kept savings estimates consistent with corrected monthly spending.
- Kept unsaved reminder details when visiting Settings and asked before closing a changed form with Escape.

- Moved the menu to the left on small screens. It stays open until you collapse it and remembers your choice. Only dialogues dim the planner.
- Pressing Escape on a save conflict keeps the draft open.
- Added configurable sections, group defaults, layout suggestions, a compact sidebar, a pearl theme and a single undo step.
- Added named bills, payment status by date, separate spending lists for each month and a seven-day preview of unpaid bills.
- Added activity charts, a daily briefing that can be hidden, and focus sessions linked to a task.

### Chat

- Kept similarly named projects separate in decision notes and model context. Updated task links in memory and goals after deleting an entry.

- Kept one Tasky above the message box and added idle gestures and reactions to typing and sending.
- Added a small network orb beside replies to show when Tasky is checking a request, answering or confirming a save.
- Added a shortcut menu, sleep, pointer tracking, a clock glance and a puzzled gesture.
- Added local greetings, date shortcuts, basic meeting drafts and optional check-ins across 39 language profiles. Some profiles share a language or writing system.
- Added editable draft cards, alternative times and replanning for delayed tasks.

### Memory and AI

- Added editable preferences, project decisions and optional observations about completed and postponed tasks.
- Moved account notes and topics into encrypted SQLite pages. Back up the private data folder before the first save with this version. Read the [upgrade notes](docs/memory.md#storage-and-upgrades).
- Added local and cloud model options, calendar conflict checks and a repeatable long-conversation comparison.

### Packaging and checks

- Added browser, standalone HTML and Windows builds.
- Added automatic offline checks for Windows and Linux.
- Included Taskify's rights notice and the bundled libraries' licence texts with the builds.

## February 2025 · Original task list

The original React app organised tasks into categories and supported adding, editing, searching for and removing tasks.
