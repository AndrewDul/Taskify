# Local conversation, memory and planning

## Model choice

In the browser served by Taskify, select **Settings → Tasky · Intelligence → Connect local AI · Ollama**. Guests can use it. A previously selected Qwen model stays selected. Disconnect and reconnect to opt into both models after installing Bielik. Check that both names appear. The offline HTML file and native apps use local commands.

With both models selected, Polish conversation goes to Bielik. English and requests for a new calendar draft go to Qwen. The adapter checks the selected names against local Ollama on each request. A change to the available models may require reconnecting. Instruction-tuned chat can use free text, subject to response checks. Drafts require validated structured output. A draft needs confirmation. Only eligible recent exchanges are reused, up to ten lines. A change of plan, a reload or clearing chat clears this short-term model context.

The optional Polish model tested here is [Bielik 4.5B Instruct](https://huggingface.co/speakleash/Bielik-4.5B-v3.0-Instruct-GGUF), using [Second State's Q4_K_M GGUF](https://huggingface.co/second-state/Bielik-4.5B-v3.0-Instruct-GGUF/tree/5ed9534f824c7c184c21320f4d339e75569d0987). Verify SHA-256 `39fb78db7c5e1582d3ef5bded109cd98606aabd5acbb5c98601155174b6763e1` for that file. Place a Modelfile next to it containing `FROM ./Bielik-4.5B-v3.0-Instruct-Q4_K_M.gguf`. In the same Ollama installation as Qwen, run `ollama create taskify-bielik:4.5b -f Modelfile`. Models stay outside Git.

We compared bilingual follow-ups using fictional data. Bielik produced a clearer Polish lunar robotics title. Both models sometimes missed constraints on materials for a handmade gift. We added instructions to check each step against the latest request. Model switching can take several seconds and cold starts can take much longer. Neither model is a reliable source of facts.

## Commands to try

- “Włącz historię pamięci” enables earlier versions after approval. Try “Moje główne zainteresowanie to fotografia”, then “Teraz najbardziej interesuje mnie robotyka” and “Jak zmieniały się moje zainteresowania?”. See [memory](memory.md).
- “Zapamiętaj, że wczoraj zdałem egzamin ROS” records a dated event after approval. Ask “Co się wydarzyło wczoraj?”, “What happened last week?” or “Pokaż moją oś czasu dla ROS”.
- “Włącz sugestie” enables help in an empty conversation. Tasky waits for a free moment between 08:00 and 21:00. An active focus timer, a booking, typing or an open form can defer the offer. The daily limit is per tab, separately for guest and signed-in mode. Closing the tab can reset it. “Nie teraz” declines. “Wycisz sugestie na tydzień” and “Wyłącz sugestie” save a longer preference after confirmation.
- “Dojazd na spotkania zajmuje mi 20 minut” reserves 20 minutes on each side of every timed Event during automatic planning. This is a fixed allowance. No map service or location data is used. “Zostaw 10 minut przerwy między zadaniami” sets a minimum. Use zero to remove either allowance. Regular rest rules still apply.
- With two existing one-off tasks, try “Najpierw Szkic, potem Druk”, “Pokaż zasady planowania”, then “Rozłóż zadania na trzy dni”. Use exact, unique titles. Each task has at most one direct predecessor. A new rule replaces its previous predecessor. Use “Usuń zależność dla Druk” to release it. Deleting a prerequisite releases its dependants.
- Automatic planning uses priorities, deadlines, dependencies, free intervals and the current day's energy. Multi-day planning tries a balanced placement followed by a compact placement, for up to fifteen tasks over two to seven days. It can miss a feasible arrangement. A failed search leaves the plan untouched. Existing fixed events stay in place. Check manually edited times, particularly travel allowances.

## What the local checks covered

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
