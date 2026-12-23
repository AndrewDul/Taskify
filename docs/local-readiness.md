# Local readiness review

## Scope and verdict

The local planner is ready for supervised everyday trials on this computer. Test accounts and fictional data cover the planner, local AI and account storage. A person still reviews every proposed change to the calendar or remembered preferences. A hosted release and unattended reminders require further checks.

## Conversation checks

Run `node --test test/repair-turns.test.mjs` for independent draft questions, spelling changes, similarly named groups, definitions and overdue work. The synthetic year repeats a move, completion and definition update daily, periodically serialising and reloading the plan. It simulates state changes and does not measure a year of uptime. The test design draws on [RADDLE](https://aclanthology.org/2021.acl-long.341/) by varying language, names, spelling and interruptions. These checks do not establish a general accuracy score.

The browser suite includes `scripts/check-companion.mjs`. It verifies touch minimisation, a scrollable conversation, cancellation, switching topics, a calendar edit, a group move and project recall. An additional local layout check used all fifteen interface languages at widths of 320, 390, 768, 1100 and 1366 CSS pixels. It measured separation of the calendar, composer and avatar. Physical keyboards, screen readers and native wording still need review.

## Multi-day requests and language checks

The local checks use fictional plans. The browser run covers a Polish mobile request longer than the old input field, a choice of dates, rejection, a corrected deadline, a recurring appointment, approval, reload and a switch between Polish and English. A separate local account check confirms that a changed preference is visible after reload and unavailable after sign-out. Android and iOS notification checks use bridge simulations.

The workspace test cycles through fifteen languages, reopens the page, checks translated controls and discards a draft without changing the saved calendar. The test opens the editor at a width of 360 CSS pixels in every language. Translation tables began with local [M2M-100](https://huggingface.co/facebook/m2m100_418M) drafts for thirteen languages and hand-written corrections for common controls. The model is unnecessary at runtime. Automated checks establish key coverage and interaction behaviour. Native readers still need to review wording and meaning, particularly longer notices. Some generated replies and platform notifications have narrower language support.

A separate Chromium check opened Today, Calendar, Tasks, Health, Work, Study, Finance, Shopping, Goals, Routines and Insights in each language at 1360 by 864 CSS pixels. All 165 views rendered without page errors or horizontal document overflow. The check uses an empty guest planner. It does not detect every clipped label or replace testing with long personal titles.

For a quick performance check, a synthetic plan held 5,000 untimed tasks. Across twenty local runs, parsing and placing a ten-entry draft took a median of about five milliseconds. A repetitive input of over 15,000 characters also took about five milliseconds at the median. These measurements cover the planning function alone on one computer. They exclude browser rendering, storage and AI inference.

The multi-day planner accepts a common daily window or separate windows by day and estimates how much work can fit. Check the draft, especially when hours vary by day or the message mixes several deadlines. The [planning notes](planning-turns.md) describe the verification cases and implementation limits.

## What to try

- Open the local server in a browser. Select **Settings → Tasky · Intelligence → Connect local AI · Ollama**. Check for the model name next to Tasky. The Windows installation can start its verified portable runtime when the loopback service is absent. Other installations need a supported local model. See [model selection and consent](local-assistant.md). The repository contains neither the runtime nor the model weights.
- Confirm “Ola pracuje nad projektem Atlas”, “Ola lubi astronomię” and “Projekt Atlas dotyczy robotyki”. Reload. Ask “Co wiesz o Oli?” and “A co lubi?”. Ask for an idea linking her hobby and project. A direct lookup follows approved links. Creative conversation uses the selected model.
- Say “Włącz analizę zadań” and approve. Accept two timed morning study drafts and decline an evening one. Ask “Czego się nauczyłeś?”. Check the proposed preference before approving. Disabling the analysis clears its observations.
- Schedule study tomorrow from 14:00 to 15:00. Say “Wypadło mi spotkanie jutro od 14:00 do 15:00”. Check the replacement time, cancel, repeat and approve. A second fixed booking over the same interval should require clarification. During a single editable meeting, try “Spotkanie się przedłużyło o 30 minut”.

- Try “Chcialbym jutro pouczyc sie ROS od czternastej do osiemnastej”. After approving, try “Nie mam czasu jutro, rozloz zadania na kolejne trzy dni”. Cancel once and check that the original session is still there.
- Add “Marek interesuje się robotyką” alongside the Atlas notes. Ask “Co laczy Ole z Markiem?” and “Skad to wiesz?”. Remove the project subject and try again. A common topic alone does not prove the two people know one another.

## Evidence and limits

| Area | Local check | Remaining limit |
| --- | --- | --- |
| Responsiveness | A synthetic lookup for one person linked to 40 projects among 1,000 entries took 455 ms before reusing the name matcher and 17 ms afterwards. A follow-up with 5,000 entries and 120 projects took 39 ms. | Single measurements on this computer. These timings exclude rendering, database reads and inference. |
| Model | A warm Qwen 3 4B Instruct instance answered a creative question in about two seconds and produced a separate timed draft in about four seconds in a direct adapter check. The earlier thinking-only build sometimes echoed the question. The adapter skips that build. A conversational reply cannot add entries. | Cold starts can take considerably longer. One inference runs at a time. The model can make factual or language mistakes. Local failures return to command handling. |
| Context | The 164-message fixture with 60 calendar entries reduced input from 9,195 to 2,570 bytes excluding instructions. Local input is capped at 6,000 JSON characters with a partial schedule flag when trimmed. | Large calendars, indirect references and ambiguous names can require clarification. Model context is a selection. All draft conflicts are checked against the plan. |
| Privacy | The browser tests use temporary accounts. Account data is encrypted on the local server. Guest requests omit financial totals, check-ins and private descriptions. Private time blocks still prevent conflicts. A concurrent save or sign-out invalidates a pending account response. | Guests use unencrypted browser storage. Text filters cannot detect every secret. Local AI uses a loopback process on the same computer. Review sensitive input and backups separately. |
| Coverage | Offline tests exercise the plan rules, data storage and model adapter. Chromium covers proposals, reloading, forgetting, opt-out, conflicts, mobile layouts and the existing planner modules. | New commitments cover today and the next two days. Multi-day recovery covers up to 15 tasks across two to seven days. It tries a balanced placement and a bounded search through alternative gaps. It can miss a feasible arrangement. |
| Delivery | Local SMTP checks cover concurrent verification, retries and opt-out. The Android emulator displayed the four-hour ROS draft and returned the saved session after a cold restart. Hide the software keyboard if it covers the approval buttons. Browser checks also cover simulated notification flows. | External mail delivery, production cloud inference and physical phone behaviour need separate checks. |

## Browser delivery

The initial server build served one 599 kB JavaScript file without compression. With the new features and Zod Mini the two browser scripts total about 577 kB before compression, or 212 kB with gzip. The React file can be reused across planner changes. The separate HTML download still embeds the scripts and assets. Tests check that it opens offline and that the browser shell requires session verification on reload.

## Repeat the checks

Run `npm test`, `npm run test:memory` and `npm run build`. With Chromium installed for Playwright, run `npm run test:browser`. The browser suite creates its own data directory. To add real local inference, first make sure Ollama is serving qwen3:4b-instruct as the highest-priority supported model. Set `TASKIFY_TEST_OLLAMA=yes` for that run. Set `TASKIFY_SEMANTIC_DIR` to the installed encoder directory for neural recall. Offline CI requires neither model.
