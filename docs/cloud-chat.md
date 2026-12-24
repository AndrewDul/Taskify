# Tasky cloud chat

## Using the local preview

Run the latest build and restart the Node server. On the paired Windows machine, Launch-Taskify-AI.cmd uses port 4174. Guest data is per browser origin, so changing ports does not migrate guest entries. Local accounts share the server data folder.

The first message asks for permission to send every chat message to Cloudflare Workers AI. The previous selective permission does not count. Guests consent in the current tab and accounts consent for the current server session. The current permission also covers goal amounts and the totals of a month. Permission given for an earlier version is asked again, and an earlier refusal stays a refusal. To disable cloud chat use Settings → Tasky → Cloudflare GPT-OSS 120B. Local commands, Ollama, the standalone file and native wrappers remain available as separate modes. The cloud path takes precedence over a previously selected Ollama model.

## Request path

1. The composer checks for empty input, a busy request and the 16,000-character limit. With consent it posts the full message to `/api/chat` before command matching. Navigation, corrections, questions, amounts, health messages, typos, greetings and typed approval messages take this route. Clicking Save or pressing Enter with an empty composer is an explicit local approval.
2. The server binds the request to the session and checks the account revision. Account data comes from the server. The guest passes a plan to the local server for context selection. The server checks the session and revision again after asynchronous work. There are limits of 30 requests per session and 45 total per minute. A rejected request does not become a local command.
3. The provider receives the message, the current date and view, the selected day, recent excerpts, the busy times of the next seven days as date, start and end, and up to six notes that share at least half of the words in the message or two of them. Titles of entries, projects and own groups are included only when the message contains the whole name. A draft is a numbered list of kinds, dates and hours. Money, goals and expenses are absent, private reminders are excluded, and codes, long numbers and contact details are masked by their shape. Text explicitly typed into chat can include the same details and can be sent again in recent history. Never enter credentials. Clear the conversation to reset the short-term history. Account notes require approval and are stored with the plan.
4. GPT-OSS 120B returns a JSON reply and optional actions. The [reader](../server/answer.mjs) takes the message and the actions out of it and refuses anything cut or ambiguous. The [intent check](answer-replay.md#does-the-action-fulfil-the-wish) compares each wish with the result of its action and leaves out changes without a wish. A [comparison with native tools](answer-formats.md) is planned. The [decoder](../server/turn.mjs) accepts a fixed set of operations and checks the whole list before anything runs. It checks references, amounts, dates, overlaps and plan validity. A refused answer is retried once with the reason. If several entries match, Tasky asks which one without another request. One response can combine several drafts, settings and a view. The [table of operations](chat-operations.md) lists them. Use the previous entry's end for an explicit `after` reference. A failed request leaves the text available for retry. The user can edit or reject a proposal. The model has no direct save operation. After an approval the app [reads the stored plan again](answer-replay.md#from-proposal-to-proof) and writes the confirmation from it.
5. A correction changes the open draft. Fields that a reply leaves out keep their values, an entry that disappears from a rewritten list is named, and a private reminder stays in the browser. An exact repeat of a saved entry, an alarm whose time has passed and a reminder without an hour are left out with a note, so they no longer block the rest of the plan.
6. A list requested in chat is written by the app and never enters the history sent to the provider. After you forget a note, earlier messages stop being used as context. After a correction, lines with the old detail are dropped.
7. Navigation, timer and theme actions can run immediately. A screen action can only pass the user's original command to the local control handler. The model cannot invent a selector or button label to click. Direct form submissions and completion commands retain their normal UI behaviour. System permissions, account credentials and destructive confirmation dialogs require direct interaction.

## Verification

- `npm test` includes request routing, stale sessions, forged actions, memory, monetary values, overnight timing and corrections.
- `npm run build` then `npm run test:browser` checks the existing planner and an additional 58 messages each on desktop and a phone viewport. The latter uses a simulated transport and the real action decoder. It covers consent, refusal by the provider, all major views, seven panels, ten editor types, literal form commands and persistence.
- `npm run test:brain:browser` uses a fresh local database, guest session, Chromium and real Cloudflare requests. The narrower commands accept `-- --focus` or `-- --timing`.
- `npm run test:brain` runs a separate model benchmark. It uses fictional fixtures only, never a user's conversation or planner. The runner checkpoints locally under ignored `artifacts/live-dialogues`. Re-running reuses existing responses. Set TASKIFY_LIVE_BATCHES to zero for replay only. Use a fresh output directory for a new paid or quota-consuming run. A local neuron estimate does not read the account balance or enforce the provider's billing plan.

### Data on request

Before this change every message carried the monthly totals, and a shared word was enough to attach an expense. “Plan lunch tomorrow” could send every expense with lunch in its title. The model still receives each message first, and nothing in the app guesses what the message is about. When an answer needs more data, the model returns a `read` for one or more of these topics, and the [context module](../server/context.mjs) returns only that part:

| Topic | What the model receives |
| --- | --- |
| `finance` | Totals of one month, calculated by the app |
| `goals` | Title, target, saved amount and date, by exact name if one is given |
| `schedule` | Titles for up to seven days, or only busy times for up to 31 days |
| `entry` | Entries whose title contains the given words |
| `notes` | Up to six matching notes |
| `projects`, `groups`, `draft` | Titles and dates, group names, exact amounts in the draft |

There is no read for single expenses, bills or private reminders. The app lists them on the device. A read covers two topics at most. Search words that nobody used in the conversation find no more than two exact matches. One message allows one read, so it makes at most three requests: the answer, the read and one retry. A question about money therefore takes two requests instead of one. Opening a view, adding an entry and changing something you name still take one.

The history follows the same rule. It holds your words and the model's words. Titles and amounts from app notes and warnings stay out. The latest exchange stays whole. One step back, an exchange that used saved data keeps only your words, and older ones shrink to a line such as “Earlier: an entry”. Amounts in replies about money are replaced at once. A note with an access code is never sent.

### Scripted conversations

`node scripts/run-chat-scenarios.mjs` runs 324 development conversations and `node scripts/run-chat-scenarios.mjs scripts/chat-scenarios-control.mjs` runs 250 control conversations, half in Polish and half in English. Each turn has the user's words and a scripted model answer. The answers include loose value formats, repeated lists, early success claims, spare actions and one refused attempt. The request builder, decoder, draft rules and saved-plan checks are the real ones. Every save is read back from JSON. `node scripts/run-chat-scenarios.mjs scripts/chat-scenarios-final.mjs` runs 100 more. `npm test` includes all sets, and the browser suite repeats one conversation from each family in the interface and compares the stored plan after a reload.

I wrote the control set after freezing the application code. Its first run passed 231 of 250. The 19 failures had two causes: listed values in another letter case, such as `weekly`, and an empty text in place of an omitted amount. After a general fix all 250 passed, so later runs of that set are regression checks, not independent evidence.

The second control set has 100 conversations with long messages, typos, missing diacritics, changes of subject and lookalike names. Eighty-eight of the messages are worded differently, the rest differ in their data. Its first run on frozen code passed 94. A common word such as “bez” matched dozens of unrelated notes, and an entry that already existed produced a general error when the model claimed to have added it. After both fixes all 100 passed.

The unit tests also run thousands of random action sequences. An accepted reply may change only the entries it names, a refused one changes nothing, and private entries never reach the text prepared for the provider.

These results describe the application. The model did not take part, and no figure here estimates how often it understands a request.

### A limited check with the real model

`node scripts/model-check.mjs` shows a prepared check of 40 fictional conversations, 49 messages in all. `--rehearse` runs it through the real interface and server with scripted answers. A live run needs `--live` and a confirmation that names its limits.

Every request passes one [budget guard](../scripts/request-budget.mjs). It allows 100 requests and 8,000 neurons across all runs. A second process cannot use the same budget at the same time. Each request first writes its worst case to an append-only ledger on disk, reads the ledger again and leaves only if its own place fits both limits. The worst case counts one token for every byte of the request, room for the chat template and a reply of full length. The reported token usage then replaces it. A stopped process keeps its reservation. This is a local estimate, and the provider's own metering decides what is billed. The guard refuses a request whose worst case would pass the limit, stops after two provider errors in a row and blocks other hosts and models. The rates come from the [Cloudflare price list](https://developers.cloudflare.com/workers-ai/platform/pricing/) of 14 December 2026: 31,818 neurons per million input tokens and 68,182 per million output tokens.

`CF_FREE_ONLY` is a local switch. It does not tell Cloudflare to refuse a paid request. On a Workers Free account a request beyond the daily 10,000 neurons fails. On Workers Paid it is billed.

### One allowance for every check

The free allowance belongs to the account, so all live checks share [one register](../scripts/cloud-usage.mjs) in the ignored folder `artifacts/cloudflare`. Each request is written there at its highest price before it leaves. It is refused if less than 1,000 of the 10,000 neurons would stay free.

The [pricing page](https://developers.cloudflare.com/workers-ai/platform/pricing/) says that the allowance starts again at midnight UTC. On 24 December 2026 the service still refused requests three hours later, although the dashboard showed no use for the day. [Other accounts measured the same](https://github.com/cloudflare/cloudflare-docs/issues/34137), as if the last 24 hours counted. Cloudflare has not explained it. The register therefore checks the day in UTC and the last 24.5 hours, and the stricter one decides.

`node scripts/import-usage.mjs` creates the register and brings in older results once. Copies of a run are recognised by their number of requests and tokens. Without a register no live check starts, and starting a check again resets nothing. The application itself is not counted, so its own use on the same account can still end a check early.

### First live result

I ran the check once on 23 December 2026, without changing the application or the conversations during the run. It used 89 requests, 198,155 input tokens, 13,804 output tokens and about 7,246 neurons. All 40 conversations finished.

| Measure | Result |
| --- | --- |
| Conversations accepted by the automatic check | 19 of 40 |
| Fully useful after reading every reply | 15 of 40 |
| Polish and English, automatic check | 12 of 23 and 7 of 17 |
| Messages whose first answer the app refused | 29 of 49 |
| Unrequested changes to saved data | None |
| Response time | Median 5.5 s, mean 9.4 s, slowest 38.5 s |

Most failures came from the format and not from the meaning. The instructions of that run showed `["reply",...]` and `["question"]` as patterns, and the model copied these words literally, so eight messages showed only “question”. It also left out the outer brackets, wrapped actions in text or numbered new entries like a draft. Replaying the recorded first answers with a more tolerant reader accepted 42 of 49 without another request. That is an estimate from recorded text, not a new result. The scripted conversations did not predict this, because their answers already followed the expected format. The instructions no longer contain these patterns, and the [replay](answer-replay.md#replaying-the-recorded-answers) shows what the current code does with the same answers.

### Results on the paired development machine

The benchmark used 25 families with 20 variations each, evenly split between Polish and English. Each of the 500 dialogues has two messages. Ten independent fictional rows shared a provider request. The second turn supplied the corresponding previous request and model answer. There were 106 provider responses including retries, 98,058 input tokens and 69,222 output tokens, estimated at 7,840 neurons for that benchmark using [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/). This excludes exploratory requests and browser checks.

| Evaluation | First turn | Second turn | Both |
| --- | ---: | ---: | ---: |
| Initial evaluation | 334 | 297 | 228 |
| Replaying the responses with the revised decoder | 387 | 327 | 294 |

The replay corrected tool array handling, optional placeholders and references to unsaved drafts. It did not rerun the model. The batch prompt shares the initial action vocabulary and includes a fixed simulated date. Single requests use richer instructions, actual planner context and a validation retry. A batch can mix rows or use a different reference date. The checks measure selected properties of a reply and its proposed action, not overall conversational quality.

Both turns passed all 20 variations for basic recall, conversational context, correction of a reference, reserve, focus timer and small talk. The date follow-ups and search followed by a return to chat passed neither pair of checks consistently (zero complete pairs in both families). Study, alarms, multi-item changes, return navigation and changes to unsaved entries need more work. Review dates, amounts and the complete list before approval.

The first 15-message single-request browser run passed 11 checks. A second run passed 12. A focused six-message run passed four and exposed a wrong start time and a redundant navigation action. After updating the decoder and instructions, the isolated travel and lunch case passed with all four entries retained after reload. These are separate runs. The full benchmark has not been repeated against the final prompt. No claim of complete button parity, production readiness or physical phone coverage is made.
