# Reviewing a multi-day draft

## What happens to a request

The browser accepts up to 16,000 characters. Oversized messages stay in the input for editing. The local multi-day route runs before the short command handlers. It needs recognisable days and planning cues. It handles Polish and English, including common omissions of Polish accents. The server limit for model prompts remains 900 characters. An unmatched long request prompts a clarification.

The parser in `shared/planning-turn.ts` uses day boundaries, task descriptions, time windows, breaks and assessment dates. It corrects common editing mistakes in control words and keeps names from the original text. It uses ideas from [split parsing for multi-intent detection](https://aclanthology.org/2023.acl-industry.64/) and [incremental dialogue state tracking](https://aclanthology.org/2021.tacl-1.34/). Taskify implements these ideas with local rules. Neither research model is bundled.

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
