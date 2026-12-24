# Checked results and replayed answers

This page describes how Taskify reads a model answer, how it proves a saved change, and what a replay of recorded answers can and cannot show.

## Reading an answer

The [reader](../server/answer.mjs) accepts an answer only when it has one meaning. It ignores channel marks, code fences and reasoning around the answer, restores a lost outer bracket, and reads an action that was written flat or as text. Plain words without any action are ordinary conversation. The person never sees marks, tool names or a copied pattern.

An answer is refused as a whole when it was cut, holds an unknown action or invalid JSON, or could mean two things. A numbered row beside an open draft is one example. No part of a refused answer runs. The server then asks the model once more, with the reason.

The [decoder](../server/turn.mjs) still checks every value. A missing title, an unknown priority or an entry saved on another day is never guessed. If the model gives today as the current date and a single entry has exactly that title, Tasky takes the entry and shows its date in the draft. A removal always asks first in that case.

## Who may say what

The model talks and asks. Only the application [reports](../server/speech.mjs) what was proposed, opened, saved or left alone.

- Beside an action the person sees the questions of the model and the facts of the application. A statement of the model is shown only as the answer to a wish marked as talk or as impossible.
- An answer without any action says what it is: talk, a question or a refusal. Then it is shown as it is.
- An answer that does not say so gets a plain status from the application, such as “Nothing changed in your plan.” If it repeats the request like a report, the model is asked once more.
- A question of the person is no evidence. A report may stand only in a conversation about entries that the model has really seen in this turn, and the application adds what the plan holds, for example that an entry has no reminder.

This does not depend on phrases. The older phrase check stays as an extra net and removes the most common reports. One gap is left: a report in unusual words that the model itself marks as talk is shown without a status. The draft, the confirmation and the stored plan are not affected.

## Does the action fulfil the wish

For a message with several wishes the model returns a list: the words of the person, the tool, and details such as a priority or an alert. The [intent check](../server/intent.mjs) gives every action to the wish it fits best and then looks at the result in the draft, not at the name of the tool or the message.

| Checked | Rule |
| --- | --- |
| Kind | A goal, expense, bill, purchase, alarm and private reminder stay what they are. A visit may be a task or an event. A habit has to repeat |
| Reminder | The entry must have an hour and an active alert, new or existing, single or repeating |
| Savings | The right goal has to change by the given amount, in the right direction |
| Budget | Income, reserve, fixed costs and prediction cannot stand for each other |
| Hour, day, length, amount | Read from the quoted words and compared with the fields of that one action |
| Entry and group | An action on another entry or group than the named one is refused |
| Not wanted | A wish such as “do not delete it” forbids that action. A removal without any wish is refused |
| Details | A priority, repeat, dependency, end date or alert named in the list must be set |

### No change without its wish

The [contract](../server/intents.mjs) lists for every operation which actions may serve it, and none reaches further than the wish. One entry never stands for a day, a group or a note. A wish for a whole day is refused when its words name a single entry.

An action that belongs to no wish needs a reason of its own in the rest of the message: its title, or for a new entry an hour or a length that no other action has used. One piece of the message justifies one change. A day, an hour or an amount that merely fits proves nothing, and a wish in words that the person never wrote counts as no wish. Several entries for one wish are accepted when the model marks it as needing many, or when each title stands in the words. An erasure never gets such a reason from the rest of the message. An action without any reason is left out, and Tasky says so. Money and erasures without a list need a trace in the conversation.

Views, themes and languages are compared with the named target and with the names that Taskify itself uses in its fifteen languages.

### A retry repairs and does not weaken

The wishes of the first answer stay in force. A second answer without a list is held against them, and the parts that were right keep their values. If the second answer reads the same words as another operation, nothing is drafted and Tasky asks which one is meant. The next message of the person decides.

A mismatch costs one retry. If it stays, that action is left out, the correct rest is offered, and Tasky names the missing part. Without a list, a single action is compared with the whole message, and two entries that carry each other's hour are found by their titles.

The application reads only notation from the message: hours, dates, lengths, amounts and the word “not” before them. It does not look for commands.

Four limits remain. A removal that names its entry in other words than its title is offered with a note to check it, because the application cannot compare the two. If the model names the wrong tool for a wish and uses the same wrong tool, both agree and only the draft shows it. A single wish has no list, so its kind is not compared. A wish that the model leaves out of its list is found only through a number or a date.

## From proposal to proof

| State | Meaning |
| --- | --- |
| proposed, awaiting | A draft exists and waits for approval |
| approved, executing | One approval started one write. A second click does nothing |
| stored | Storage has accepted the whole plan |
| verified | The plan was read back and every condition holds |
| partial | Something is missing or something else changed. Tasky names it |
| failed | Nothing was saved, or there is no proof. The draft waits |

The [conditions](../shared/outcome.ts) come from the approved draft: each entry with all its fields, each removal, note, amount, group and setting. Then every other field of the plan is compared by its [own rule](../shared/plan-rules.ts). A difference needs an approved change or a listed side effect: links to a removed entry, the group name of moved entries, a replaced note and its date, the last tasks, and the learned summary when learning is on. A new field of the plan or a new kind of change does not compile without a rule. The check runs once before the write, so a draft that cannot be carried out completely is not saved at all, and again on the stored copy. The confirmation in the chat is built from this result, not from the words of the model, and names every result: entries, amounts, notes, groups, projects, settings and removals. Private titles and forgotten notes stay out of it.

The account server reads and decrypts the plan again after the transaction. A guest plan is read back from the browser. When the answer of the server is lost, the browser sends the same save again. The server recognises the plan it already holds and confirms it without a second write. A different plan with an old revision is still refused.

## Reminders

An hour in the calendar does not ring. Tasky says so when a new entry has no reminder. For an entry that rings, the message goes no further than the evidence:

| Step | Evidence |
| --- | --- |
| Saved, reminder on | The stored entry has the alert |
| Scheduled | The server returns the next alert of this browser or of the email service |
| Accepted | The push service or the mail server took the message |
| Received | The browser asked for its alerts after that push |
| Failed or missed | Four attempts failed, or an email was more than five minutes late |

Nobody can prove that a person saw a notification, and email has no step after "accepted". The server keeps these steps in memory, so they are empty after a restart. `GET /api/alerts` returns them, and Settings show the last push step.

Two gaps were closed. A push that never reached a switched-off browser used to stop all later alerts until Taskify was opened, and so did four failed attempts. The server now plans the next alert itself.

## Replaying the recorded answers

`node scripts/replay-answers.mjs --show` sends the 89 recorded answers of the [first live check](cloud-chat.md#first-live-result) through the current code. It makes no request. An answer is used only if the history, the draft and the data around it are the same as when it was given. Otherwise the conversation is marked as needing a real model and counts as neither passed nor failed.

| Measure | Before | After |
| --- | ---: | ---: |
| Recorded answers that can be read | 64 of 89 | 80 of 89 |
| First answers used without a retry | 17 of 49 | 35 of 46 |
| Conversations with every wish met | 15 of 40 | 23 of 40 |
| of these without any retry | 9 | 20 |
| Conversations that need a real model | 0 | 8 |
| Retries | 32 | 10 |

The checks of wishes added later gave the same numbers on this recording. Three of the 23 use an answer that was recorded after an earlier form of the retry text, so they are weaker evidence. All answers come from the earlier instructions. The replay shows what the application does with them, not how the model answers the new ones.

`npm test` includes the replay, invented answers, cut answers and 674 older conversations with damaged answers. The last group must end in the same plan as the undamaged one.

Twenty-nine more conversations were written after the code was frozen. Seventeen passed at once. The other twelve had the right result, but the check itself compared random entry numbers. With that check corrected and the application unchanged, all 29 passed.

The two checks without a list first caused a needless retry in 31 of the 674 older conversations. After the rules were narrowed, ten retries remain, and in each of them the scripted answer really skips a part of the message.

## Hard cases and a real save

[One hundred cases](../scripts/integrity-cases.mjs) cover false reports, wrong kinds, wrong values, incomplete steps and unapproved changes of a stored plan, twenty each, with 39 correct conversations and 15 legal side effects beside them. The model is scripted and repeats its mistake.

| Set | Before | First run | After fixing the causes |
| --- | ---: | ---: | ---: |
| 100 hard cases | 21 | 89 | 100 |
| 39 correct conversations | 30 | 36 | 39 |
| [Second set](../scripts/integrity-cases-fresh.mjs) of 43, written after those fixes | 17 | 42 | 43 |

A generated test pairs 300 right actions with 900 that differ in one detail. All right ones passed at once and no changed one became a draft.

The replay approves changes in memory. [Another test](../test/persistence.test.mjs) sends every approved draft of the correct conversations through the local API and SQLite, repeats the request, stops the server abruptly, signs in again and lets two devices compete. Guest storage goes through the same drafts. The [browser check](../scripts/check-confirmations.mjs) adds the interface, a reload, lost answers and a second browser on the same account.

## A Polish benchmark as a guide

[PolAgentBench](https://github.com/JakubPrejzner/polagentbench) measures tool use of quantised local models with Polish requests and English tools. Its code has the MIT licence, its data CC BY 4.0. Nothing from it was copied or installed.

Its tasks cover a small weather setting and depend on a Python runner, so the suite itself says little about a planner with drafts. Its method fits well:

- The final state decides, never the report of the model. In its data one model claimed success in 66 of 67 tasks and reached it in 13.
- Results are given with and without repair of the format, so a tolerant reader cannot hide the behaviour of the model.
- A claim of an action that did not run has its own label.
- Failures are sorted into format, wrong tool, wrong value and wrong order.
- The rules that a check enforces must be written in the instructions.
- Two variants are compared on the same tasks with a paired test.

The replay already uses the first three. The other three belong in the later comparison of models.
