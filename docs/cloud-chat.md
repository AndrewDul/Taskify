# Tasky cloud chat

## Using the local preview

Run the latest build and restart the Node server. On the paired Windows machine, Launch-Taskify-AI.cmd uses port 4174. Guest data is per browser origin, so changing ports does not migrate guest entries. Local accounts share the server data folder.

The first message asks for permission to send every chat message to Cloudflare Workers AI. The previous selective permission does not count. Guests consent in the current tab and accounts consent for the current server session. To disable cloud chat use Settings → Tasky → Cloudflare GPT-OSS 120B. Local commands, Ollama, the standalone file and native wrappers remain available as separate modes. The cloud path takes precedence over a previously selected Ollama model.

## Request path

1. The composer checks for empty input, a busy request and the 16,000-character limit. With consent it posts the full message to `/api/chat` before command matching. Navigation, corrections, questions, amounts, health messages, typos, greetings and typed approval messages take this route. Clicking Save or pressing Enter with an empty composer is an explicit local approval.
2. The server binds the request to the session and checks the account revision. Account data comes from the server. The guest passes a plan to the local server for context selection. The server checks the session and revision again after asynchronous work. There are limits of 30 requests per session and 45 total per minute. A rejected request does not become a local command.
3. The provider receives the message, current date and view, selected day, up to twelve recent excerpts, a draft extract, selected notes, groups, projects, budget and up to 24 entries. Private reminders are excluded from stored schedule context. Text explicitly typed into chat can include the same details and can be sent again in recent history. Never enter credentials. Clear the conversation to reset the short-term history. Account notes require approval and are stored with the plan.
4. GPT-OSS 120B returns a JSON reply and optional actions. The server decodes a fixed set of operations, checks references, amounts, dates, overlaps and plan validity and can retry a structurally invalid output once. It supports multiple draft entries and a view change in one response. Use the previous entry's end for an explicit `after` reference. A failed request leaves the text available for retry. The user can edit or reject a proposal. The model has no direct save operation.
5. Navigation, timer and theme actions can run immediately. A screen action can only pass the user's original command to the local control handler. The model cannot invent a selector or button label to click. Direct form submissions and completion commands retain their normal UI behaviour. System permissions, account credentials and destructive confirmation dialogs require direct interaction.

## Verification

- `npm test` includes request routing, stale sessions, forged actions, memory, monetary values, overnight timing and corrections.
- `npm run build` then `npm run test:browser` checks the existing planner and an additional 58 messages each on desktop and a phone viewport. The latter uses a simulated transport and the real action decoder. It covers consent, refusal by the provider, all major views, seven panels, ten editor types, literal form commands and persistence.
- `npm run test:brain:browser` uses a fresh local database, guest session, Chromium and real Cloudflare requests. The narrower commands accept `-- --focus` or `-- --timing`.
- `npm run test:brain` runs a separate model benchmark. It uses fictional fixtures only, never a user's conversation or planner. The runner checkpoints locally under ignored `artifacts/live-dialogues`. Re-running reuses existing responses. Set TASKIFY_LIVE_BATCHES to zero for replay only. Use a fresh output directory for a new paid or quota-consuming run. A local neuron estimate does not read the account balance or enforce the provider's billing plan.

### Results on the paired development machine

The benchmark used 25 families with 20 variations each, evenly split between Polish and English. Each of the 500 dialogues has two messages. Ten independent fictional rows shared a provider request. The second turn supplied the corresponding previous request and model answer. There were 106 provider responses including retries, 98,058 input tokens and 69,222 output tokens, estimated at 7,840 neurons for that benchmark using [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/). This excludes exploratory requests and browser checks.

| Evaluation | First turn | Second turn | Both |
| --- | ---: | ---: | ---: |
| Initial evaluation | 334 | 297 | 228 |
| Replaying the responses with the revised decoder | 387 | 327 | 294 |

The replay corrected tool array handling, optional placeholders and references to unsaved drafts. It did not rerun the model. The batch prompt shares the initial action vocabulary and includes a fixed simulated date. Single requests use richer instructions, actual planner context and a validation retry. A batch can mix rows or use a different reference date. The checks measure selected properties of a reply and its proposed action, not overall conversational quality.

Both turns passed all 20 variations for basic recall, conversational context, correction of a reference, reserve, focus timer and small talk. The date follow-ups and search followed by a return to chat passed neither pair of checks consistently (zero complete pairs in both families). Study, alarms, multi-item changes, return navigation and changes to unsaved entries need more work. Review dates, amounts and the complete list before approval.

The first 15-message single-request browser run passed 11 checks. A second run passed 12. A focused six-message run passed four and exposed a wrong start time and a redundant navigation action. After updating the decoder and instructions, the isolated travel and lunch case passed with all four entries retained after reload. These are separate runs. The full benchmark has not been repeated against the final prompt. No claim of complete button parity, production readiness or physical phone coverage is made.
