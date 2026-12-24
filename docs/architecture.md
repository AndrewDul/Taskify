# How Taskify works

[Cloud chat](cloud-chat.md) sends the message to the model before command handling. In offline mode the [multi-day planner](planning-turns.md) runs before short commands in the browser. Its working state is kept in the current chat. Confirmed entries use the existing save, validation and conflict checks. The workspace language in `src/i18n.ts` is a browser preference. Translated option labels retain the same stored values, so the account and guest plan formats are unchanged.

Taskify has three parts. React renders the planner, a shared TypeScript library interprets requests and checks schedules, and a Node.js server manages local accounts. The browser can also run the standalone build without the account server.

## Companion and conversation state

A command can open a page, group or supported information panel with the same mounted Assistant. The compact view hides the user's own lines, retains the composer and renders replies with a scrollable fade. Minimising it keeps the draft. Forms for editing data and consent questions still require an explicit decision. The normal Tasky view keeps the existing chat layout.

The dispatcher checks interruptions, previews and cancellation before passing text to an unfinished request. A topic switch clears its waiting state before processing the new request. Explicit navigation can preserve an open draft. Definitions and catch-up proposals use the same validation and approval path as other local proposals. These are local rules informed by [conversation repair patterns](https://learning.rasa.com/rasa-pro/deviations-from-happypath/). The application does not depend on Rasa.

## From a request to a saved plan

1. The [conversation view](../src/assistant.tsx) checks whether the user is answering a question or editing a draft. Local commands cover common tasks in English and Polish.
2. The [organiser](../shared/organiser.ts) can ask for a missing date, suggest a first step or prepare a project. The [planner](../shared/planner.ts) checks calendar entries, recurring events and requested breaks.
3. When an optional model is needed, the [context builder](../shared/tasky.ts) selects relevant notes, calendar entries and conversation lines. The model can propose changes. It has no direct write access to the database.
4. Taskify checks the response structure, dates and scheduling conflicts. A private appointment can block a slot without its title going to the model. The user reviews the proposal before saving.
5. The browser saves guest changes locally. For a signed-in user, the server checks the submitted revision. If another edit has already advanced that revision, the server rejects the stale save.

For a single Ollama request, “bez pamięci” or “without memory” uses an empty plan and omits recent conversation. The client omits guest data, the account server skips semantic lookup and the model adapter ignores the saved style. The browser checks proposed times against the real calendar before showing a draft. This option applies to local model context for one turn. It leaves existing notes and the visible chat intact.

### Concurrent changes and recovery

The browser loads the session before opening a workspace. Each account request carries a separate session marker issued with the plan. A changed cookie invalidates the old tab even when both accounts have the same revision. Signing in or out starts a fresh document. Other tabs recheck on an account change and on return. Cloud consent and push registration are tied to the session. Older clients must be reloaded before saving.

Guest saves compare the exact snapshot under a Web Lock, with an IndexedDB transaction as a fallback. Each write stamps a new revision, including undo and starting empty. A stale edit stays in its form and the proposed plan can be downloaded before reloading. If a guest plan cannot be parsed, editing is blocked. Recovery accepts a validated Taskify JSON export after confirmation and keeps the original locally. Recovery files are unencrypted. A failed server lookup never silently switches to a guest plan.

Idle tabs check the latest plan when the page becomes visible or receives a storage update. An account tab posts its revision to `/api/snapshot` using the session marker. The browser applies a newer plan only while its original workspace remains idle and unchanged. Open forms, drafts and saves defer this refresh. An applied update invalidates undo for the old revision.

### Dates, completions and alerts

Moving a completed one-off entry corrects its date and keeps its check and any recorded study minutes. Reopening clears the completion. A session crossing midnight appears on both days but counts towards progress on its start date only. Recurring checks belong to individual dates. Lists show the next occurrence on days without a scheduled entry. Ended series remain available under All.

The planner includes adjacent days when checking availability. Appointments can meet at an exact boundary. A dated entry is compared with the relevant occurrence of each series, however far away. Two recurring schedules are compared for 90 days from their first shared active window. The editor and calendar ask before accepting a clash. Drafts warn before approval. Automatic scheduling avoids occupied slots including private activities.

New alerts need a future occurrence. Historical reminders already stored can remain while other entries change. The account server checks changes against the saved revision and recalculates device schedules. Alerts due at the same time have distinct notification tags. Delivery still depends on browser permissions and the device.

Polish commands accept accents, missing accents and mixed spelling. Only command matching folds letters. Original names and titles retain their spelling. The parser handles spoken hour ranges, fractional hours and dates before study requests. Questions asking for a suggestion stay in conversation. A recognised change still needs approval.

“Nie mam czasu jutro, rozłóż zadania na kolejne trzy dni” moves that day's eligible work. “Przeplanuj najbliższe trzy dni” covers overdue and untimed tasks. Tasky balances work over two to seven days, checks project deadlines and leaves at least five minutes between activities. Existing fixed appointments, active tasks and private routines stay in place. The preview contains up to 15 whole tasks. If the planner cannot place every selected task, it returns no draft.

## Chat feedback

For a single timed activity, the local parser removes the date, reads a compound duration and resolves the start and end on the requested day. It keeps the rest of the title, including subject numbers. Explicit ranges and lengths must agree. An afternoon or evening start followed by a morning finish crosses midnight. Equal or ambiguous reverse times require clarification. A duration without a start stays untimed. Tasky checks these commands before asking an optional model. Requests for multiple blocks with breaks still use the scheduling window.

Tasky sits above the right edge of the composer, including on the welcome screen. The [character renderer](../src/mascot.tsx) uses one canvas for glances, head tilts, stretches and sleepy blinks. Typing interrupts idle gestures. Sending a message triggers a small hop, even when a local command returns immediately.

The [network orb](../src/neural.tsx) pulses lilac while waiting and turns blue when Tasky replies. A confirmed save flashes mint and a validation warning flashes amber. Older replies remain silver. The visual cues never delay a reply or block typing. With reduced motion enabled, the character stays still and the orb changes colour without pulsing.

## Bills and spending

The original budget remains the baseline. Each change stores a snapshot effective from the first day of the selected month until the next change. Deposits and withdrawals are dated in pennies and affect remaining funds separately from purchases. An opening balance precedes the transfer history. Goal links are user-approved task identifiers.

Editing one due date excludes it from the original rule and creates a separate one-off charge. Editing future dates splits the series before that date and preserves the original monthly anchor across short months. Future edits cannot replace payments. The whole plan is committed in one revision.

Finance shows the selected month. A named bill has an amount in pounds, a first due date, an optional end date and an optional reminder. Payment marks belong to individual dates. A monthly charge on the last few days of the month moves to the last available day in a shorter month. Correcting a paid one-off bill requires confirmation. A series edit cannot erase a paid date or change a paid rate. End the series and add a new bill for a future price change.

Tasky asks for pounds when it recognises another currency. Costs and savings targets must be positive. An underestimated monthly cost can be corrected in the same conversation. A new goal uses the projected month of completion and the current day of the month, capped at the last day of shorter months. This assumes a constant monthly surplus. It does not record a deposit.

Keep only unlisted amounts in Other fixed costs. The monthly total uses the higher of the spending estimate and the sum of purchases, named charges and other fixed costs. Marking a charge paid does not add an expense. Reminders hide the bill name. Ask “Show my bills” or “Dodaj rachunek za internet £35 co miesiąc 15 dnia” to review records or create a draft.

## One reply from cloud chat

The server module [turn.mjs](../server/turn.mjs) turns a model answer into a checked result: an ordered list of view actions, a proposed change and a text. [draft.ts](../shared/draft.ts) combines that change with the open draft, and both the browser and the scripted conversations use it. The browser sends draft entries with their identifiers to the local server, so a correction finds its entry. The provider receives neither identifiers nor notes attached to entries. [context.mjs](../server/context.mjs) decides what the provider may see and answers one [read](cloud-chat.md#data-on-request) per message. [context-notes.ts](../shared/context-notes.ts) selects saved notes, [finance.ts](../shared/finance.ts) prepares the monthly totals and [history.ts](../shared/history.ts) keeps amounts and private titles out of later requests.

A draft survives an unrelated save, such as ticking off another task. It is refused once an entry that it edits has changed.

## Where data lives

**Guest workspace.** Plans and approved notes use local browser storage without additional encryption. Each browser origin has separate guest data. A different port can therefore show a different guest workspace.

**Local account.** The [server](../server/main.mjs) uses SQLite. Plan contents and [notebook pages](../server/plan-store.mjs) are encrypted. Account details such as the registered email and usage counters are stored separately. Anyone with access to both the database and the local key can read encrypted plans. Protect the entire data folder.

**Conversation.** The current tab keeps recent messages and selected earlier details. Clear chat leaves saved tasks, goals and approved notes in place. Review or delete those in Memory. The [memory guide](memory.md) explains corrections, opt-in learning, backups and the limits of retrieval.

The local server listens on the loopback interface. A second device cannot reach it using its own localhost address. Production hosting and cross-device synchronisation remain on the [roadmap](../ROADMAP.md).

## Optional AI connections

- **Local commands** work immediately. They use the shared rules without contacting a model.
- **Ollama** can run [Qwen and an optional Polish Bielik model](local-assistant.md) on the same computer. The [local adapter](../server/local-model.mjs) checks the installed model list. Select the local AI option in Settings once the model is available.
- **Workers AI** uses GPT-OSS 120B through the [server adapter](../server/cloud.mjs). Use a paired Windows profile or configure the server environment with `CF_ACCOUNT`, `CF_TOKEN` and `CF_FREE_ONLY=yes`. The flag records operator intent. Check the provider plan and usage separately. Keep the token out of browser code, commits, screenshots and logs.

Guests and signed-in users can opt in on first send or in Settings. Every submitted message, including financial and health details, goes to the provider alongside selected context. Stored private reminders are excluded from the schedule. Failed cloud requests leave the message available to retry. Voice dictation can also use a service supplied by the browser.

## Builds and verification

The browser loads React separately so the server can cache unchanged hashed files across builds. It serves gzip when the browser accepts it. HTML and account responses stay outside the compressed cache. The standalone build inlines the application, React and three translation bundles into one script for offline and mobile use. Shared validation uses the functional Zod Mini interface.

The service worker caches the browser shell. A reload without the server shows the session recovery message, preventing accidental access to another workspace. The standalone file can start offline.

- `npm start` builds the client and starts the local server. `npm run serve` starts a previously built client. Run `npm run build` after client changes.
- `dist/` contains the browser build. `artifacts/Taskify.html` is the standalone planner. The Windows packaging script also includes the account server. Build outputs and private profiles are excluded from Git.
- `npm test` exercises planning, account separation, memory, model validation and rendering. `npm run test:memory` checks a fictional long conversation locally.
- `npm run test:live` and `npm run test:memory:live` send fictional requests to the configured provider. They consume provider allowance and are excluded from automatic checks.

The browser is the primary interface. The separate Android and iPhone experiments in [mobile](../mobile/) need physical device verification. Calendar export, a browser reminder and a system alarm are different actions.
## Workspace layouts

Areas have stable keys and editable names. Each group can be assigned to one area. Removing the area leaves the groups available on their own. Existing Work, Health and University groups are mapped without rewriting tasks. A local command router handles navigation, theme and help before optional model calls. A question about how to perform an action waits for an answer.

The left sidebar stays open across section changes. The browser remembers desktop icon mode and the smaller screen menu separately. Tablets make room for the open menu and phones show it over the planner. Navigation leaves the workspace interactive. Escape dismisses the top dialogue before the menu, so a save conflict cannot close the editor underneath.

Customise lets you reorder sections, hide them, change the default type and colour for a group, or start from School, University, Business or Personal. A hidden group keeps its entries and reminders. Its entries can still appear in the calendar and search. Layouts belong to the plan. Sidebar width and the pearl theme belong to this browser.

“Prowadzę firmę”, “Hide Finance” and “Dodaj sekcję Warsztat na spotkania” prepare a reviewable layout. The last ordinary plan edit can be undone in this tab. A later edit or change of account invalidates that snapshot. Changes to permissions and memories are excluded. An undo does not recall notifications or separately exported calendar copies.

Insights counts checked activities, logged focus time and completed study sessions over the selected period. Untimed study uses the planned duration unless the user recorded an actual duration. Private reminders are excluded.

## Reminder delivery

The local account server can send generic reminders through Nodemailer with TLS on port 465 or required STARTTLS on other ports. SMTP is opt-in. Set TASKIFY_SMTP_HOST, TASKIFY_SMTP_PORT, TASKIFY_SMTP_FROM, TASKIFY_SMTP_USER and TASKIFY_SMTP_PASSWORD in the launch environment. Only a signed-in user can request a code. The recipient comes from the account record. Verification is bound to that user and session for ten minutes with five guesses. The database retains the account reference and schedule, not an email copy or verification code.

The worker checks every fifteen seconds. Simultaneous alerts share a single message without titles, amounts, dates or health details. A failed delivery has three short retries. The five-minute catch-up window limits stale alerts. Disabling, deleting or locking an account stops future deliveries. Sign-out leaves a verified subscription active. A provider may still deliver an in-flight message. The test transport only accepts loopback and fictional recipients.

The server plans the next alert itself after each one and keeps the [last known step](answer-replay.md#reminders) of a delivery in memory.

## Local generation

The local adapter restricts requests to the selected local models on the loopback interface. On Windows, if no service is running, it can launch the verified portable Ollama executable from the private data folder on connection. An existing Ollama service takes precedence. A local failure returns control to the built-in planner. It never retries the request with a cloud provider.

The response schema for conversation permits only text. Explicit scheduling requests can return up to five new entries for local checks and review. Taskify rejects incomplete replies, unavailable models, conflicting drafts, sensitive fields and obsolete account revisions. The local thread uses up to ten recent lines in the tab and resets after a plan change. Only the local model can receive the additional context of up to four approved connections. This does not make generated advice authoritative. The user reviews all proposed writes.

## Local conversations

With cloud chat off, the chat routes supported Polish and English requests locally. A pending question holds the incomplete list in the current tab. A list can have up to five one-off entries and one recognised preference. No partial list is saved. “Tylko zadania” removes the proposed note. Calendar follow-ups store a date, mode, duration and cursor, then query the latest plan. Clearing the chat drops this context. The listening mode keeps a broad subject and turn count in the tab. These turns are excluded from model history. The optional model handles conversations outside local rules when enabled.

“Zaplanuj dzień” prioritises project deadlines and uses a rough effort estimate from task length, kind and explicit wording. The scheduler checks the first 40 eligible untimed tasks and offers up to 15 whole entries before 21:00. The check-in can favour easier tasks or more demanding work. Gaps include time for rest. “Dlaczego tak?” explains the ordering while the draft is open. Explicit requests for a new session with breaks divide the requested work into blocks of up to 10, 25 or 45 minutes. Existing tasks keep their lengths. Today's energy is not projected onto tomorrow.

The offline audit in `test/conversation-audit.test.mjs` combines synthetic wording, errors and planner conditions. These are regression cases with expected answers, not an accuracy estimate for open conversation. Run `npm test` and then `npm run build` and `npm run test:browser` for the account and mobile browser flows.

## Briefing, focus and conversation

The welcome view shows outstanding work, project deadlines and free minutes from 08:00 to 21:00 local time. Its fold button remembers the setting in this browser. When Finance is visible, the count of unpaid bills covers today and the next six dates, including any in the following month. Opening that list is a local query. The same named bill can be retrieved with “Ile płacę za internet?” or “When is internet due?”.

Click the seated Tasky or the options button for a check-in, focus, rescheduling, customisation, language selection and chat controls. Mouse movement can steer the eyes. Tasky rests after two minutes without activity. The animation stops in a hidden tab and respects reduced motion.

The daily invitation in the briefing and bell opens an optional check-in. Only answered scales have scores, from one to ten, including sleep quality. A session response lives in the assistant for the current day until reload, sign-out or dismissal. Saving instead adds a timestamped check-in to the plan. The most recent response today guides the focus suggestion. Insights can disable daily requests, remove entries or erase the history. Each average uses the number of answers for that scale in the selected calendar period through today. Model input, planning notes and activity counters exclude these scores.

“Spóźnię się 30 minut” and “Reschedule my day” offer new times for eligible one-off tasks and study entries due today. Fixed events, recurring entries and private reminders stay in place. The draft shows conflicts and allows edits before approval. Changing the underlying plan invalidates a pending draft.

Language selection guides speech input and breaks ties in command detection. Local vocabulary covers greetings, day and week views, basic dated entries, check-ins and confirmation. English and Polish have wider planning, workspace and finance commands. Free-form replies depend on the optional model and its language support. The browser chooses an initial workspace language from the device locale. A saved selection overrides that choice. The English keys and fourteen translation tables in `src/locales` are bundled locally. User text, internal enum values and currency remain unchanged. Budget amounts use GBP.
