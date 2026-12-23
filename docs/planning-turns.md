# Reviewing a multi-day draft

## What happens to a request

The browser accepts up to 16,000 characters. Oversized messages stay in the input for editing. The local multi-day route runs before the short command handlers. It needs recognisable days and planning cues. It handles Polish and English, including common omissions of Polish accents. Ordinary model chat still has a 900-character limit. With a connected provider, an unmatched planning request with recognisable days and intent can instead use structured interpretation. Local input can span 16,000 characters. It is split at sentence boundaries into up to eight sections of at most 2,400 characters. The optional cloud path accepts one section only. A sentence which cannot be split safely, a blocked request, incomplete model output or a failed check leads to clarification rather than a partial save.

The parser in `shared/planning-turn.ts` uses day boundaries, task descriptions, time windows, breaks and assessment dates. It corrects common editing mistakes in control words and keeps names from the original text. It uses ideas from [split parsing for multi-intent detection](https://aclanthology.org/2023.acl-industry.64/) and [incremental dialogue state tracking](https://aclanthology.org/2021.tacl-1.34/). Taskify implements these ideas with local rules. Neither research model is bundled.

## Operating the planner with a draft open

Calendar navigation can run while a day is being clarified. A date in a navigation request changes the view and leaves the draft date intact. New scheduled entries appear in a separate, read-only preview on their date. The normal approval path persists them and returns the calendar selection to the first scheduled date. A failed write retains the draft.

The browser can offer a conflict review. It keeps matching wake-ups, lists overlaps with existing entries and preserves those entries on save. Past times require a separate opt-in. When an evening interpretation is proposed during conflict review, check the suggested time in the editable draft. A private reminder still needs its own time.

An empty, focused chat composer accepts ordinary changes on Enter. Repeated key presses, composition and modified Enter do not approve them. Escape cancels the current proposal. Removal and explicit health consent have dedicated confirmation controls.

Budget commands use the existing monthly income field unless they name reserve, costs or expected spending. Savings targets create a Goal with no deposit. Named group requests keep the group on the entry, with Study mapped to a study session. Read the draft before saving.

Local screen commands use the active view's controls. Try “show buttons”, “click Week”, “set field Title: Exhibition” and “submit form”. A number refers to a listed element only while its identity and label still match. Ambiguous names need a list number. Login, browser permission and system prompts still require direct interaction. Model responses cannot issue screen commands.

### Regression checks

Run `node --test test/chat-controls.test.mjs` for the command and merge rules. After building, run `npm run test:browser` for the workflows in `scripts/check-chat-controls.mjs`. They use temporary data.

- Review a day with a matching wake-up and an overlapping event. Change the selected day while reviewing, then confirm and read the result after reload.
- Cancel a budget change, approve a second one and check costs, reserve and item counts. Check the goal type and the group and duration of study entries.
- Exercise named and numbered controls, check labels and open ten editor variants. Save synthetic entries on desktop and cancel on a phone viewport.
- Wait for server sign-in before entering commands. Verify successful writes and sign in from another browser context to check the same entries in Goals, Finance, Health, Study and Calendar.

The label check covers visible, enabled controls for the views in the fixture. It does not exercise every conditional button, device-specific request or account management action.

## Planning a single day in conversation

A Polish request that names a day without activities opens a question. An ordered description can mix appointments, activities without a time and a finish such as “do dziewiątej”. The browser keeps these points together while the user clarifies an hour or changes the day. It checks existing calendar entries again when it builds the preview. The user can edit estimates in the preview. A range ending after midnight shows “(+1)”.

A start and finish may describe the same appointment even if the journey length appears between them. The parser splits the description at time and activity cues with or without commas. It works backwards from the appointment to propose a departure. An explicit return home uses the outward journey as an estimate. Outside conflict review, a bedtime that would precede the evening activities prompts a question about the evening hour. Confirming that interpretation only opens the draft.

If a first attempt produces an empty outline for a complex day, an explicitly connected local model can attempt structured extraction. Existing eligibility, privacy and evidence checks still apply. A failed extraction keeps the local question. This does not enable a new cloud route. The browser suite uses a simulated response for repeatability. The same check can use a selected local model on synthetic data.

When a statement about taking medication accompanies ordinary activities, the planner can set the private clause aside and flag the omission. It never turns that clause into a guessed alert. Set the reminder separately with an exact time. If the planner cannot separate the activities safely, it can ask the user to rephrase them. These are local language rules. They do not guarantee coverage of arbitrary prose.

After saving multiple entries Tasky lists their dates, times and titles, masking private names. Asking about a day reads the calendar again. If the user reports missing activities, Tasky asks for the day before comparing titles and offering additions. Spelling variants can still need manual review.

Closing a workspace view by chat returns to the full conversation. A request to remove a day's tasks shows the eligible entries on a dated list. Only the Remove button approves it. A typed “yes” leaves the data unchanged. The operation covers open, one-off tasks, study and events starting that day. Alarms, private entries, completed tasks and repeating series stay in place. The app checks the selection again and clears links to removed items.

Run `node --test test/day-story.test.mjs` for the local rules. The mobile check in `scripts/check-day-story.mjs` runs in the browser suite with synthetic data, a fixed clock and model requests blocked.

## Interpretation and review

The model quotes tasks, study subjects, availability, durations and deadlines using a strict Zod schema. The extraction request contains no account plan, memory or chat history. The browser resolves relative dates using its own clock, checks the quoted names and numbers against the input, then runs the same agenda builder and conflict checks as other drafts. The model cannot approve a change. This structure catches many invented values but cannot prove that a natural-language request has been fully understood.

An in-memory XState session moves between interpretation, clarification, review and saving. It rejects a changed plan snapshot. Use a numbered reference to rename, drop or swap an item in a daily list. Opening a view leaves the active draft in the current tab. Cancelling and clearing chat discard it. A separate local route can combine opening the calendar, moving one recognised task and reading the recorded budget. Only an explicit price in pounds participates in that calculation.

Overdue work and new agendas share a reader for day-specific windows. The browser searches alternatives with a bounded number of attempts and retains the original task identifiers. A failed search is not proof that no schedule exists.

## Decisions and checks

- Two plausible assessment dates produce a choice. A clear correction overrides the earlier date. A follow-up date or new availability rebuilds the draft in the open conversation.
- The scheduler groups short list entries, estimates one block per group and splits explicit durations into sessions. The time window can extend through midnight. It considers existing commitments, travel, rest and the current energy check-in. Gaps remain free in the calendar. They can be filled later by other changes.
- The scheduler places intervals in order, following the non-overlap principle in [Google's scheduling guide](https://developers.google.com/optimization/scheduling/job_shop). It uses the first available gap. It does not optimise every possible order. If necessary, it tries shorter sessions and explains the adjustment. A schedule that still cannot fit needs a correction.
- Confirmed calendar entries are the source of truth for assessment dates. Changes require approval. The browser tests check refusal, reload, conflict avoidance and the absence of AI requests on this path.

## Day lists and unfinished work

A list such as “Plan tomorrow 9–15 drawing, phone call, shopping” preserves separate activities, including repeated ones. Without hours Tasky asks for availability. The list allows up to forty entries. Durations can be estimates. A named exam is optional. Ask for a draft preview while choosing between dates. A preview does not confirm either date.

“Reschedule overdue tasks from tomorrow over 3 days 9–17” uses the same window each day for up to fourteen days. Without hours it tries 09:00–21:00. The catch-up route considers up to eighty open one-off tasks and study sessions. It looks at saved project and goal links, orders prerequisites first and uses free gaps. Fixed commitments, private entries, journey buffers and rest can make a move impossible. The whole proposal is withheld if a task cannot fit. The heuristic can miss a different feasible ordering. The [scheduling constraints](https://developers.google.com/optimization/scheduling/job_shop) are implemented locally.

## Limits and repeatable checks

The original planner supports one shared availability window, one assessment and an optional study period through Sunday. The additional route in `shared/agenda.ts` accepts separately named deadlines and one or more availability windows per day. For example, try “Plan essay for 2 hours by 12 May, maps by 16 May. Tomorrow 9–12 and 15–17, Friday 16–19.” To correct an open draft, try “maps actually 18 May” or “Friday 14–18”.

The scheduler reserves dated work first. It considers preparation in deadline order and finishes it before the deadline day. With named tasks it adds separate preparation only for explicit durations. It asks for free hours if a message includes blocked times. Dates before names, mixed exclusions, repeated subject names and unusual word order may need more turns. It can propose up to 80 work blocks in a two-month horizon. A draft estimates effort and should be reviewed for completeness.

Run `node --test test/planning-turn.test.mjs test/agenda.test.mjs test/opinions.test.mjs test/locales.test.mjs` for the synthetic cases. The original hundred variations combine two language templates with spelling, time and calendar changes. A further 72 variations exercise separate daily hours and existing appointments. These tests do not measure accuracy on unseen conversations. Run `npm run build` and `npm run test:browser` for the mobile draft, language switching, offline file and account checks. `node scripts/audit-layout.mjs` measures the English layout across seven viewport sizes. The Polish workspace check covers mobile drafts and desktop navigation.
