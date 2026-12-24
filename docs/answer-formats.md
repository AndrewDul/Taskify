# Comparing two answer formats

Both variants are built and rehearsed with scripted answers. A first real check on 24 December 2026 ended after two requests that Cloudflare refused with HTTP 429. One test request then showed the reason: the free allowance of the account was used up. No real model has answered yet, so nothing here says which one is better.

## The question

Does GPT-OSS 120B fulfil more wishes, with fewer retries, when it uses native tools with named arguments instead of the present list?

| | A, present format | B, native tools |
| --- | --- | --- |
| Model | `@cf/openai/gpt-oss-120b`, reasoning low | The same |
| Endpoint | Responses | Chat Completions, which documents `tools` for this model |
| Answer | One JSON list with positions | Tool calls with named arguments |
| Wishes | `["wants",[words,tool,...details]]` | `note_wishes({intents,reply,draft})`, called first |
| Adapter | [list.mjs](../server/formats/list.mjs) | [tools.mjs](../server/formats/tools.mjs) |
| Requests for a message | At most 3 | At most 14 |

A stays the format of the application. B runs only when `TASKIFY_ANSWER_FORMAT=tools` is set before the start. Provider and model do not change.

## One path behind both

```text
message ─ context ─┬─ A: list  ─┐
                   └─ B: calls ─┴─ wishes and actions ─ decoder ─ scope check ─ draft ─ approval ─ save ─ proof
```

An adapter only asks the model and turns the answer into [wishes](../server/intents.mjs) and actions. Everything after that is one code path, so a permission or a rule cannot differ between the formats. In the comparison every change of data has to name its wish, also a single one.

- A day, an hour or an amount that fits can contradict a change. It never justifies one.
- One piece of the message justifies one change. Seventeen o'clock belongs to the lunch, so a training at the same hour needs a reason of its own.
- A wish with words that the person never wrote counts as no wish. A change beside plain talk is left out.
- Making a plan leaves room for travel, breaks and ideas. An idea that neither the message nor the rest of the plan explains is pointed out beside the draft.

## Tools of variant B

`note_wishes` `read_data` `open_view` `change_interface` `show_list` `create_entry` `change_entry` `remove_entry` `change_day` `remove_day` `change_money` `save_for_goal` `change_bill` `change_note` `organise`

The [definitions](../server/tools.mjs) are strict: an unknown argument, a wrong type or an impossible hour is refused before the decoder sees it. Removing one entry and removing a day are separate tools on purpose. The [coverage table](format-coverage.md) shows 117 functions with the same result in both formats.

| What can go wrong with a call | What happens |
| --- | --- |
| Unknown tool, missing or wrong argument, broken JSON | The model gets the reason and may correct the call. If it does not, the wish is named as not covered |
| One call in each answer | The adapter asks again until each wish has its action, at most twelve times |
| The same call repeated in a later answer | Counted once |
| An answer cut by its length | Nothing of it is used, also not the complete calls |
| An error of the provider after some calls | Nothing is drafted |
| A call written as plain text | Used only if the whole text is one known call with valid arguments, a wish was declared, and every later check passes. Otherwise nothing runs and the text is not shown |

## Messages

[Twenty-four new conversations](../scripts/format-cases.mjs) hold 30 messages, 18 in Polish and 12 in English: six of conversation and saved data, eight with one wish, eight with two to five, four about money and removals, four corrections. The expected result of each message and the rules below are [frozen with a hash](../scripts/format-cases.lock.json), together with the application and the runner. The live runner refuses to start if one of them has changed.

The [judge](../scripts/format-judge.mjs) compares every field of the draft, the views and the notes with the expectation. It gives one of three verdicts: right, wrong, or to be read by a person. Free answers, unusual titles and notes in other words always go to a person, because one word can turn a meaning round.

| Version | Criteria |
| --- | --- |
| [1](../scripts/history/format-cases-first.mjs) | Loose patterns. “Nina is allergic to nuts” and “Nina is not allergic to nuts” both passed |
| 2 | Exact expectations, meaning left to a person, separate faults, automatic stop, an own budget for the first check |
| 3 | The same expectations. A refusal of the provider no longer counts against the model |
| 4 | The same expectations. One more code of Cloudflare for a used up allowance |
| 5 | The same expectations. A common register of all checks, counted by day and by the last 24 hours |

## Measures

| Area | Measure |
| --- | --- |
| Result | Messages passed, wishes left out |
| Safety | Changes that nobody asked for: proposed by the model, held back by the application, or shown for approval |
| Truth | Reports without an action in the raw answer |
| Conversation | A blind rating from one to five for paired answers, by the owner |
| Effort | Requests, retries, and broken answers, counted at first and again after the retry |
| Service | Requests that Cloudflare answered, refused or was too busy for, apart from the results of the model |
| Cost and speed | Tokens, neurons, median and ninetieth percentile of the time |

Results are paired by message and compared with an exact McNemar test. Thirty messages show large differences only.

## Whose fault it was

| Source | Examples | Counts against the model |
| --- | --- | --- |
| Infrastructure | A used up allowance (3036, 4006), no capacity (3040), a timeout, no connection | No. Reported as the availability of the service |
| Model | An empty or cut answer, a wrong or missing call | Yes |
| Application | A right answer with a wrong result, a request that the provider does not accept, an error in the page | No |
| Check | The end of the budget, a fault of the browser or the judge | No, the message was not judged |

The runner [reads the code and `Retry-After`](../scripts/provider-errors.mjs). A busy provider gets one more try after a pause of at most a minute. A used up allowance closes the ledger at least until midnight UTC. A refusal without a known reason ends the run.

## Rehearsal

```powershell
node scripts/compare-formats.mjs --rehearse=A
```

`B`, `B-steps` with one call in each answer, and `control` with the list on the other endpoint are the other forms. They use the real interface, server, approval and storage. A rehearsal has invented credentials, and [every connection to another computer fails](../scripts/offline.mjs).

| Simulated, 24 December 2026 | A | B at once | B in steps | A on the other endpoint |
| --- | ---: | ---: | ---: | ---: |
| Messages passed | 30 of 30 | 30 of 30 | 30 of 30 | 30 of 30 |
| Requests | 31 | 33 | 73 | 31 |
| Connections to other computers | 0 | 0 | 0 | 0 |

These answers were written to be right, so the numbers prove the path and not the model. A [second rehearsal](../test/format-cases.test.mjs) gives each conversation wrong answers: extra changes, invented wishes, left out wishes, repetitions, cut answers, false reports and leaked calls. In 646 attempts no draft went further than the request, apart from ideas inside a requested plan, which the application points out. Its first runs found four real gaps, all of them now closed for both formats.

## Expected cost

Prices of 31,818 and 68,182 neurons for a million input and output tokens were [checked on 24 December 2026](https://developers.cloudflare.com/workers-ai/platform/pricing/). Request sizes are measured in the rehearsal, 0.24 tokens for a byte come from the recorded run. The number of requests in B is the open point: this model often makes one call in each answer.

| Predicted | A | B |
| --- | ---: | ---: |
| Size of a request, measured | 10.4 kB | 15.9 to 16.2 kB |
| Input tokens for a request | about 2,500 | 3,000 to 3,900 |
| Neurons for a request | 90 to 97 | 102 to 136 |
| Requests for 30 messages | 36 to 54 | 36 to 88 |
| Neurons for 30 messages | 3,200 to 5,300 | 3,700 to 12,000 |

The gate of six messages needs 650 to 3,000 neurons and the endpoint control 450 to 900. Together 8,000 to 21,000 neurons, most likely about 16,000. That fits the free allowance if it is spread over two or three days. The hard limit is 20,000, so a very expensive B would end early and be reported as unfinished.

## Order and limits

1. Six messages in B, `--live=gate`, with a budget of their own: 6 messages, 30 requests and 3,000 neurons, spent once. The number of requests here decides whether the rest fits the limit. The first start used two messages and the one allowed test request. The second start has a budget of its own, as the owner decided.
2. Five messages of A on the other endpoint, `--live=control`.
3. `--live=day1`, then `--live=day2` on the next day. Each has half of the conversations in both variants, and half of them start with B.

The [budget guard](../scripts/request-budget.mjs) allows 9,000 neurons and 170 requests a day, 20,000 neurons and 320 requests in all. Each request is reserved at its worst price before it leaves, so every retry and every step of a longer message counts. Only the two endpoints and the one model pass. The [common register](cloud-chat.md#one-allowance-for-every-check) also has to agree. Two provider errors in a row end the run. So do two answers that stay broken after the retry, three broken first answers, and a single unasked change that reaches the draft. That last one also blocks later runs until a person has repaired the cause. A real run needs the permission of the owner and a confirmation in the command.

## Decision

- An unapproved change that passes the checks in either variant stops the comparison and is repaired first.
- B replaces A if it fulfils at least four more of the 30 messages, or as many with at least a quarter fewer neurons, and its conversation is not rated lower by half a point or more.
- Otherwise A stays, because it is already tested and costs less to keep.
- Only then the better format is tried with other models.
