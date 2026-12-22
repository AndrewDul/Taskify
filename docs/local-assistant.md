# Local conversation, memory and planning

## Current dialogue and language review

Tasky recognises selected misspellings in questions and scheduling commands. These rules leave draft confirmations alone. A message such as “Zmieńmy temat. Jak zacząć naukę fotografii?” starts a new dialogue immediately. The earlier messages remain visible but are left out of the next prompt. Approved memory stays available unless the user requests a reply without memory. The command does not silently approve a pending draft. Tasky also distinguishes a question about learning to speak English from an explicit request to answer in English. When asked for one practical tip, the local model gets a shorter output instruction. It can still suggest several actions.

On this computer the 100 bilingual cases passed again, with all 200 turns routed to the expected language. Mean input before instructions was 316 bytes. Median latency was 331 ms and p95 was 2,136 ms during concurrent local checks. These times include direct answers and model switching. We also checked the 24 longer dialogue turns and the ten local model prompts.

Run `node scripts/check-open-chat.mjs` for three additional conversations about photography, a book club and autumn leaves. The script prints the fictional dialogue for review. Check whether the answer reflects the changed constraint, whether it is a reasonable length, and whether it carries details across unrelated topics. A pass only checks routing, topic boundaries and the absence of unexpected edits. The models can still recommend a camera setting the phone does not have or put several suggestions into one sentence.

Run `node scripts/audit-copy.mjs` for a local inventory of text in the client, shared modules and server. It produced 216 JSX text entries, 60 literal labels and 1,857 candidate strings in 59 files. These are occurrences, including technical text and fragments. The inventory cannot identify every runtime string or verify a translation. All 39 dictionaries have distinct save and cancel actions. Polish dialogue now covers budget labels, progress, changes of plan, chat clearing and speech input failures. The wider workspace still uses English in forms, navigation, accessibility labels and recovery messages.

## Previous local checks

The same bilingual test that previously passed 94 cases now passed all 100 on this computer. All 200 turns selected the expected language. Of these, 120 used generation. Median response time was 292 ms and the 95th percentile was 1,221 ms, including direct replies. Mean input before instructions stayed at 317 bytes. These numbers describe a single local run.

Short edits recognise a word inside a hyphenated name. When the prompt explicitly requests a capitalised word, the adapter can repair a single unambiguous spelling difference. Multiple close spellings are left to the model. A creative request to keep the recalled goal name can use the exact title above a short caption.

Run `node scripts/check-long-chat.mjs` with Ollama for four additional six-turn dialogues. All 24 checks passed in this run, including language changes, personal references, edits and topic changes. The checks cover required words, unwanted references and unexpected plan changes. They do not measure how natural the full answer sounds. Results below from earlier runs are retained for comparison.

## Model choice

In the browser served by Taskify, select **Settings → Tasky · Intelligence → Connect local AI · Ollama**. Guests can use it. A previously selected Qwen model stays selected. Disconnect and reconnect to opt into both models after installing Bielik. Check that both names appear. The offline HTML file and native apps use local commands.

With both models selected, Polish conversation goes to Bielik. English and requests for a new calendar draft go to Qwen. The adapter checks the selected names against local Ollama on each request. A change to the available models may require reconnecting. Instruction-tuned chat can use free text, subject to response checks. Drafts require validated structured output. A draft needs confirmation. Only eligible recent exchanges are reused, up to ten lines. A change of plan, a reload or clearing chat clears this short-term model context.

The optional Polish model tested here is [Bielik 4.5B Instruct](https://huggingface.co/speakleash/Bielik-4.5B-v3.0-Instruct-GGUF), using [Second State's Q4_K_M GGUF](https://huggingface.co/second-state/Bielik-4.5B-v3.0-Instruct-GGUF/tree/5ed9534f824c7c184c21320f4d339e75569d0987). Verify SHA-256 `39fb78db7c5e1582d3ef5bded109cd98606aabd5acbb5c98601155174b6763e1` for that file. Place a Modelfile next to it containing `FROM ./Bielik-4.5B-v3.0-Instruct-Q4_K_M.gguf`. In the same Ollama installation as Qwen, run `ollama create taskify-bielik:4.5b -f Modelfile`. Models stay outside Git.

We compared bilingual follow-ups using fictional data. Bielik produced a clearer Polish lunar robotics title. Both models sometimes missed constraints on materials for a handmade gift. We added instructions to check each step against the latest request. Model switching can take several seconds and cold starts can take much longer. Neither model is a reliable source of facts.

## Commands to try

- “Włącz historię pamięci” enables earlier versions after approval. Try “Moje główne zainteresowanie to fotografia”, then “Teraz najbardziej interesuje mnie robotyka” and “Jak zmieniały się moje zainteresowania?”. See [memory](memory.md).
- “Zapamiętaj, że wczoraj zdałem egzamin ROS” records a dated event after approval. Ask “Co się wydarzyło wczoraj?”, “What happened last week?” or “Pokaż moją oś czasu dla ROS”.
- “Włącz sugestie” enables help in an empty conversation. Tasky waits for a free moment between 08:00 and 21:00. An active focus timer, a booking, typing or an open form can defer the offer. Basic offers have a daily limit per tab, separately for guest and signed-in mode. Closing the tab can reset it. See the optional response settings below to share a pause through the plan. “Nie teraz” declines. “Wycisz sugestie na tydzień” and “Wyłącz sugestie” save a longer preference after confirmation.
- “Dojazd na spotkania zajmuje mi 20 minut” reserves 20 minutes on each side of every timed Event during automatic planning. This is a fixed allowance. No map service or location data is used. “Zostaw 10 minut przerwy między zadaniami” sets a minimum. Use zero to remove either allowance. Regular rest rules still apply.
- With two existing one-off tasks, try “Najpierw Szkic, potem Druk”, “Pokaż zasady planowania”, then “Rozłóż zadania na trzy dni”. Use exact, unique titles. Each task has at most one direct predecessor. A new rule replaces its previous predecessor. Use “Usuń zależność dla Druk” to release it. Deleting a prerequisite releases its dependants.
- Automatic planning uses priorities, deadlines, dependencies, free intervals and the current day's energy. Multi-day planning tries a balanced placement followed by a compact placement, for up to fifteen tasks over two to seven days. If the balanced attempt fails, the second search tries alternative gaps within a budget of 800 steps. A feasible arrangement can still be missed. A failed search leaves the plan untouched. Existing fixed events stay in place. Check manually edited times, particularly travel allowances.

## Everyday use

- After enabling history, approve “Moim głównym celem jest egzamin ROS”, then “Teraz mój główny cel to robotyka”. Try “Jaki jest mój główny cel?”, “A wcześniej?” and “Skąd to wiesz?”. The last question quotes the approved note and its recorded date when available.
- Approve “Ola to moja siostra” and “Ola lubi astronomię”. Try “Who is my sister?” or “Co lubi moja siostra?”. With two possible sisters Tasky asks you to choose. A request for a gift idea can use the matching interest in local conversation. Start a fresh discussion with “Nowy temat”. Include “bez pamięci” to omit personal context from a local model request.
- Approve “Włącz adaptacyjne sugestie” to let Tasky adjust offers. It stores up to twelve responses with the local day and hour. The response history excludes message text. A refusal counts when you decline the offer. Acceptance counts when you approve the resulting plan. The last four weeks inform the schedule. Two successive refusals leave three days between offers and three leave a week. A single leading time of day with at least two more approvals than declines becomes the preferred period.
- “Proponuj mi pomoc wieczorem” or “Sugestie co 5 dni” sets a manual preference. Manual choices take precedence. Ask “Jak często proponujesz pomoc?” or say “Zresetuj ustawienia sugestii” to erase these preferences and feedback. Closing the tab without responding does not create a response.
- For an Event named Trening, approve “Dojazd na Trening zajął mi 27 minut” and “Powrót z Trening zajął mi 18 minut”. Ask “Ile trwa dojazd na Trening?” or say “Usuń pomiary dojazdu na Trening”. The median of the last five approved measurements in each direction overrides the general allowance for that Event. Missing directions use the general allowance. There is no location tracking or live traffic service.
- Idle browser tabs can reload a changed plan when you return. Finish open forms and drafts before expecting a refresh. A newly loaded plan clears the earlier undo state. Guest plans stay in that browser. Signed-in changes use the account revision on the local server.
- After 21:00 the briefing shows time available until midnight. Automatic planning still ends at 21:00. Breaks and journeys reduce available time around existing appointments.

## What the local checks covered

### Local bilingual check

Run `node scripts/check-bilingual.mjs` with Qwen and Bielik installed. It uses ten fictional topics, five two-turn patterns per topic and two languages. Each conversation starts with a fresh history. The check requires a specified word or name on both turns, excludes an obsolete term on selected follow-ups and rejects any proposed change. It also checks language routing. The patterns cover renaming, shortening an invitation, a goal followed by a motto, a family question and a typo followed by a topic switch.

The first exploratory run passed 62 of 100 cases. Ten Polish follow-ups used a word that also means password. We changed that prompt to ask for a motto, leaving the sensitive text filter in place. With the revised cases the three successive runs passed 88, 92 and 94. The original run is therefore only a diagnostic reference. The last run passed 44 of 50 Polish and all 50 English cases. All 200 turns were routed to the intended language. The six remaining misses involved a changed or omitted name in Polish. The script exits with a failure when any case misses its target.

Of the 200 turns, 121 used generation and 79 used direct handling such as approved recall or literal edits. A missed explicit spelling constraint can trigger one additional generation within the same timeout. The median turn took 376 ms, including direct replies. The 95th percentile was 2,143 ms. Mean serialised input before instructions was 317 bytes, compared with 319 on the first run of the revised set. These figures are machine-specific. The check does not establish general conversation quality, factual accuracy or fluency. Review the actual wording before choosing a model.

### Daily review

“Co mam dziś na głowie?” or “What does my day look like?” gives a local summary. It counts pending one-off tasks through today, study minutes, linked goals and upcoming unpaid bills. It can use the latest check-in. It omits private entries and bill amounts. “Pomóż mi ogarnąć dzień” and “Help me organise my day” can also propose slots for today's flexible tasks. Existing calendar entries keep their times. Approval is required.

### Other checks

- Run `node scripts/check-local-chat.mjs` with the models installed in Ollama. Ten checks cover Polish and English turns on fictional data, including two exact word substitutions handled in the adapter. These checks cover specific constraints, without grading the full quality of the prose.
- The touch tests also check history follow-ups, family questions, different journey times, invalid minutes, editing a draft, feedback pauses and idle tab refresh.
- Android reuses an unchanged alert queue and restores the planned local time when the time zone changes. An isolated emulator test with exact scheduling allowed checked unchanged sync, a simulated time zone change and one background notification. Android queued it 121 ms after the target. The full chat-to-alert retest was interrupted when the emulator lost a Google font provider. Delivery on physical phones remains unverified.

- The mobile browser test registers a synthetic account, approves two interests and a dated event, reloads the plan and checks the timeline. It also removes earlier versions and checks another reload.
- A separate touch test starts with overdue work, declines the offer, reloads, advances a day and checks that accepting help only opens a draft. The test verifies the saved task order and travel and rest settings.
- On an Android emulator the keyboard hid after a Polish study request, leaving the confirmation controls visible. With exact alarms unavailable, one background notification arrived roughly 90 seconds late. Check system permissions before relying on timings. The iOS check uses a simulated bridge.
- A local in-memory lookup over 1,000 synthetic events, one current interest and 500 earlier interests took about 32 ms for the first query. The median of 500 subsequent queries on the same snapshot was below 0.1 ms. This excludes storage, the network and language model inference. A changed plan needs a new index.

## Design references

- We reviewed the [Qwen](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) and [Meta Llama](https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct) model cards. We tested Qwen and Bielik locally. [Anthropic's context engineering guide](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) and [xAI's structured outputs](https://docs.x.ai/developers/model-capabilities/text/structured-outputs) informed context selection and the draft boundary.
- [Graphiti](https://github.com/getzep/graphiti) distinguishes when an event happened from when it became known. Taskify keeps these dates on approved notes and builds a local chronological view for each plan.
- [ProactiveAgent](https://github.com/thunlp/ProactiveAgent) and [ChatGPT Pulse](https://openai.com/index/introducing-chatgpt-pulse/) informed the tests for usefulness, timing and dismissal.
- Google's [job shop](https://developers.google.com/optimization/scheduling/job_shop) and [time windows](https://developers.google.com/optimization/routing/vrptw) examples informed ordering and interval checks. Taskify implements a bounded heuristic in TypeScript.
- Android's [keyboard](https://developer.android.com/develop/ui/views/layout/sw-keyboard) and [alarm guidance](https://developer.android.com/develop/background-work/services/alarms/schedule) informed the emulator checks. Delivery timing still depends on operating system permissions and power management.

These references informed the implementation. The features above run without hosted AI, a graph database or an external scheduling service.
