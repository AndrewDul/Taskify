# How Tasky should remember a plan

A useful test is to agree on a deadline, talk about other things, correct the deadline and ask for a plan in a new conversation. Tasky should use the correction, respect existing appointments and ask about any missing details. Clearing a chat should leave only information the user chose to keep.

## Corrections within a plan

The names, alternative dates and daily availability in an unfinished multi-day request stay in the open chat. An answer to a date question revises the draft. Saving creates calendar entries. Asking about a named exam after reload reads those entries. Clearing chat drops the pending question. Changing the workspace language leaves saved text alone.

A short preference can be offered for review. Mixed commands, uncertain statements or temporary likes are poor evidence of a lasting preference. The preference shortcut skips these cases. The regression cases in `test/agenda.test.mjs` also distinguish time spent from money spent.

## Personal meanings and project links

For a term without a confirmed meaning, ask “What does glint mean?” and then say “Glint means a first sketch”. The draft is a personal note. Approval uses the existing guest or signed-in plan store. A later definition with the same normalised term replaces the old one after review. Use Memory to forget the note. A glossary entry records what the user said and does not train the model or verify a public fact.

“Show project Atlas” looks up exact project or linked goal names. The assistant follows saved task IDs, shows current dates and completion marks and excludes private tasks. This only works where the plan contains explicit links. It does not infer a project just from similar words in a title.

## Preferences across conversations

Each approved like or dislike has its own subject. Changing one keeps unrelated preferences available. The original wording is shown for review. A unique Polish noun ending can suggest a match for negation. Check the proposed replacement before accepting. With history enabled the previous wording has a start and end date when known. Forgetting that subject also removes its historical versions. After ninety days a dated opinion needs confirmation.

The open planning question only lives in the current conversation. Approval stores the resulting entries in the guest plan or the signed-in account. An assessment lookup reads the current non-private calendar entries. Moving or deleting a matching entry changes the next answer. See [multi-day drafts](planning-turns.md).

## Finding notes in larger plans

Active notes, the keyword index and the timeline have separate snapshots. They are held in weak maps keyed by the plan object and remain local to the process. They are rebuilt as needed after loading a different plan. The active list also checks the current day and confirmation dates, so a fact can expire without a new save. A change to a project title, an open topic or a note invalidates the keyword list. Editing an archived entry invalidates the timeline.

In a synthetic local comparison we created 2,000 notes, one containing “teatr”. We requested the active notes and the single search result, alternating builds for 13 pairs. First reads took 146 and 72 ms respectively. Median time across the next 12 pairs fell from about 87 ms to 0.18 ms. This measures just the two functions on one machine. Language generation, database access and network time are excluded. Comparing the input arrays still takes work proportional to their length.

The recovery test uses 5,000 tasks, 2,000 notes and 10,000 check-ins. It simulates a failed final write, confirms the damaged source survives, retries and rejects a stale writer. Browser coverage uses 5,000 tasks and confirms that searching, completing and reloading the final entry leaves all the others intact.

## Changing circumstances

Tasky can propose a new home or job from a direct statement such as “I just moved to York” or “Zaczęłam pracę jako grafik”. Confirmation replaces the matching current fact. Only an enabled history keeps its previous value. Asking where you used to live reads the previous entry, and “And before that?” steps back again. An expired note still needs review before Tasky can use it as current context.

“Moja siostra lubi teatr” needs one active, confirmed relationship. When several people match, Tasky asks for a name. A reply such as “Chodzi mi o Olę” selects one unambiguous match for the previous statement. Tasky rechecks the current role before offering a change. Switching topics, clearing chat or replacing the plan discards this clarification.

“Moja siostra już nie lubi teatru” can match “Ola lubi teatr”. Tasky compares known grammatical forms and requests confirmation before removing a single matching note. Unknown forms and multiple matching notes need review. A follow-up about interests uses the person identified in the preceding answer. No new relationship is inferred from shared interests.

After recalling the current main goal, a direct creative follow-up can pass its title to the local model as a single line of history. This excludes previous goals and unrelated turns. The usual planner context still depends on the question and the account. “Without memory” skips that history. A goal from the archive cannot supply the title.

## Research and decisions

- [LangChain short-term memory](https://docs.langchain.com/oss/python/langchain/short-term-memory) describes trimming and summarising history. Keep recent turns verbatim where possible and select earlier planning constraints locally. This avoids a second model call each time.
- [Letta memory blocks](https://docs.letta.com/v1-sdk/memory/memory-blocks) and [archival memory](https://docs.letta.com/v1-sdk/memory/archival-memory) separate always-visible instructions from retrieved records. Reserve space for explicit planning rules. Retrieve project details only when useful.
- [Mem0](https://docs.mem0.ai/core-concepts/how-it-works) scopes recall to a user, deduplicates facts and ranks matches. Use the signed-in account as the boundary. Replace superseded preferences and let the user inspect and forget them.
- [SQLite full-text search](https://www.sqlite.org/fts5.html) can persist a searchable vocabulary. Keep personal text inside encrypted records and score a single account in memory. This trades some CPU for simpler deletion and avoids an extra hosted index. Revisit this choice after measuring large individual accounts.
- [LongMemEval](https://arxiv.org/abs/2410.10813) tests facts, reasoning across sessions, time, corrections and knowing when information is missing. Those behaviours guide the synthetic scenarios below. This is a project test suite, not a run of the full benchmark.
- [Cloudflare prompt caching](https://developers.cloudflare.com/workers-ai/features/prompt-caching/) favours a stable prefix. Place stable instructions first and compare input token counts separately from any cache savings.

## Acceptance checks

1. Save a preference, sign out and sign back in. Change it and verify only the new value is used.
2. Check two accounts, a stale save, an interrupted save, deletion and an older database.
3. Fill a conversation with unrelated turns. Recover the original project and its latest deadline, exclude private data and ask when the requested fact is absent.
4. Learn only from eligible activity after opt-in. Give the current request priority over a saved preference and a saved preference priority over an observed pattern.
5. Compare like-for-like fictional requests using provider-reported input tokens. Check details in the reply separately. A shorter request alone does not demonstrate correct recall.

## Storage and upgrades

The local server keeps account notes and topics in SQLite pages of up to 32 entries per row. The primary key selects one account and orders its pages. Each encrypted page is bound to its account and position. The encrypted plan contains counts, tasks and project references. Calendar-only edits reuse existing memory pages. A stale revision or a failed write rolls back the entire change. Removing an account cascades to its pages.

Existing accounts are read in their original format until the next successful save. Before upgrading, stop all older launchers sharing the folder and back up the complete private data folder while the server is stopped. Keep the backup private. Older builds cannot read the new split format. Restore the matching backup to roll back. Never run old and new servers against the same database.

## Local semantic search

From the repository root run `py -3.11 scripts/setup-memory.py` on Windows or `python3.11 scripts/setup-memory.py` on Linux. Installation downloads a pinned [ONNX conversion](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) of [multilingual MiniLM](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2), verifies both file digests and creates an isolated Python environment under the ignored private data directory. Model weights and dependencies stay outside Git and the portable archive. No provider account is needed.

For a signed-in search the local server retrieves records for the session owner. The encoder sees all distinct eligible entries in pages of 512, excluding named decisions, session rules and flagged private text. Normalised mean-pooled vectors are kept in RAM for a single account revision. A save, logout or deletion clears them. The worker times out when idle. Taskify checks the session and revision again before returning candidates. Explicit decisions use exact names. MiniSearch ranks near spellings in a per-plan, in-memory index. Reciprocal ranks combine spelling and neural results after exact matches. A spelling guess alone cannot select a note for editing. Dated episodes have their own newest-first history results. Chat marks approximate answers and shows the saved text. Similarity is a hint, never authority to change the plan. No semantic search requests go to cloud AI.

If a search returns a single eligible note, the next turn can say “Zmień to na …” or “Zapomnij to”. A correction previews both versions. A new turn, a changed answer, a missing record or clearing the chat prevents an implicit replacement. A separate opt-in local language model may use up to two additional matching approved notes within its existing five-note budget. It receives no extra check-ins, profile names, project titles or open topics from semantic search. The cloud prompt uses its previous selection policy.

Guest, standalone, mobile and model-free installations retain local word search and a compact bilingual vocabulary. The optional integration test runs when the model is installed. Set TASKIFY_SEMANTIC_DIR to the absolute model folder when running the browser suite against its temporary server.

## Finding and correcting a plan

Search memory or ask “Znajdź w pamięci ROS”. A temporary index maps whole words to approved notes, project titles and open topics for the current plan. It ignores accents and recognises a small set of English and Polish equivalents. Changing the plan rebuilds the index on demand. Exact decision titles take precedence when asking what was agreed. Search in chat returns up to eight matches. The model has a separate context budget of up to five selected notes.

Use Feedback on an upcoming task or say “Słuchaj, plan nie działa”. Tasky asks which plan and what gets in the way. Review covers upcoming public one-off tasks and study sessions. You can request shorter sessions, a length in minutes, mornings or evenings. A change to study length can include an editable subject preference in the preview. “Tylko dziś” leaves it out. New study plans for that subject use the accepted length unless the request gives another one. Forget the note to return to the ordinary defaults. The complaint stays out of the saved note and model history.

Check-ins have their own history inside the encrypted account plan. Guest history is unencrypted in browser storage. Session-only responses are excluded from that history. Only manual approval saves responses. Skipping for the day saves just the date.

## When Tasky offers help

The briefing and bell flag overdue public tasks, unfinished work that exceeds the remaining free minutes up to 21:00 and project steps at risk within a week. “Check my plan” previews up to three whole task moves into free daytime slots with five-minute margins around busy periods. Private items block time without appearing in the suggestion. A project deadline limits moves. “Mute suggestions today”, “Mute suggestions for a week” and “Turn off suggestions” take effect on approval. An explicit review remains available.

“Compare weeks” compares completed tasks by scheduled date across the previous two complete seven-day periods. With Planning patterns enabled it also checks repeated postponements and actual study durations over 28 days. Three completed sessions in one subject and a typical duration differing from at least 70% of plans by ten minutes or more can trigger an offer. Only an approved rule changes subject defaults. Removing patterns erases observations. A supportive exchange can stop at listening or lead to a small step or a schedule preview. Comments in that exchange stay out of model history.

## What the planner learns

With Planning patterns enabled, Tasky looks at up to twelve eligible completed study sessions ordered by scheduled date. At least three check-offs and a 70% majority in the morning or evening trigger a question in Memory or in response to “What have you noticed?”. A check-off can happen hours after the work. The preference takes effect only if accepted. A one-off request overrides it. The median of at least three actual durations informs study length unless the user specifies a duration.

“What do I put off?” identifies a task moved at least twice. “Help me start” looks for a ten-minute gap today or tomorrow, including private appointments in the conflict check. The proposed task waits for confirmation. Switching learning off erases observations. Approved preferences remain editable in Memory.

## Conversation and project decisions

The current tab holds at most 59 visible messages. Up to 24 older short user statements can survive in temporary context when they contain planning facts and pass the privacy filters. Clearing chat removes both lists. The current unapproved proposal is separate and can still be resumed or discarded. A reload discards temporary conversation state.

Decision notes use the full project name, including numbers. For example, “ROS” and “ROS 2” can have separate deadlines. When preparing model input, an explicitly named topic takes priority over topics in recent conversation. A direct question about a named decision looks up that name locally. This is text matching and can still miss aliases or ambiguous wording.

Project progress and the recent tasks shortcut refer to task identifiers. Removing a task clears those links while retaining the project, even after its last step is removed. Undo restores the links. An expense recorded from the shopping list stays in Finance when the shopping item is deleted. Overnight activities can be relevant on both dates, subject to the same privacy filters.

Try “Termin projektu Latarnia to 2027-06-09.” followed by “Zapamiętaj ustalenia o projekcie Latarnia”. Review the candidate, approve, clear chat and ask “Co ustaliliśmy o projekcie Latarnia?”. English commands include “Remember decisions about project Lighthouse” and “What did we agree about project Lighthouse?”. A named lookup uses local rules. An unknown topic returns no saved decisions.

The chat displays up to 59 messages and keeps up to 24 earlier user statements with planning cues in the tab. Clear chat drops both. Clearing also drops unconfirmed drafts, pending dates, missing titles and incomplete reminder questions. Minimising the companion keeps the conversation in the tab. A decision note uses the user's own short statements containing the named topic. It skips questions, private turns and common relative dates. The new note replaces the previous note for that topic only after approval. Review the preview carefully, especially for multiple deadlines or ambiguous dates. Edit or delete the result in Memory. Forgetting a note also removes earlier messages from the context used for later replies, while they stay visible on screen.

### Notes for cloud chat

Cloud chat has its own [selection](../shared/context-notes.ts). It compares inflected forms, gives rare shared words more weight, adds confirmed relations and follows one rare proper name to notes that share it. A word found in many notes counts for nothing. Up to six notes are sent, none when nothing matches, each with the date it was saved. An earlier version kept in the history is marked as past. Notes flagged as private and notes with an access code are left out. The model can also ask once for notes with other words. A note is sent by default only if it shares two words with the message or half of them. On a working set of 24 questions the previous selection found 16 of the matching notes and this one finds 22 without a read, among 40, 400 and 3,000 fictional notes. I used that set while writing the selection, so it is not independent evidence. Choosing among 3,000 notes took 80 to 150 ms on this computer.

Tasky can replace one named note with a corrected fact in a single step. A similar note is only pointed out. “Do not save this” leaves memory alone and still allows Tasky to use the detail in the open conversation. “Forget” removes the note and its earlier versions.

The browser, local model server and cloud client use a common context builder. Short exchanges stay together. Longer ones retain the last four lines and up to six earlier lines ranked for relevance within a 1,850-character history budget. Token counts depend on the model. The planner selects up to five notes and four active projects. The calendar starts with ten entries and expands for busy days up to sixty. It favours timed appointments on the requested date and marks an incomplete selection. The final overlap check uses the full plan, including private appointments, before presenting a task proposal.

For a single clear statement such as “The deadline for project Lighthouse is 2027-06-09”, Tasky can offer a local note immediately. This shortcut recognises explicit project names and valid current or future dates in YYYY-MM-DD format. It does not change a calendar deadline. That remains a separate edit.

## A reproducible check

Run `npm run test:memory` for the local check. With a configured Workers AI profile, `npm run test:memory:live` makes four provider requests with fictional data. The test compares the previous selection of 60 upcoming events and 12 recent lines with the new selection. Both use identical instructions, the same model and a conversation of 164 messages. The fixture starts with a project deadline, corrects it, then moves through 80 unrelated exchanges.

In a local GPT-OSS 120B run, the provider reported 3,379 input tokens with the previous selection. The model lacked the earlier decision. With the new selection the request used 1,384 input tokens and recovered both the corrected date and the report priority. That is 59% fewer input tokens on this fixture. Starting a fresh conversation with the approved note took 1,157 input tokens. A fourth query about an unrelated project returned “Nie wiem”.

The separate five-turn planning test initially lost the chosen priority when the assistant's earlier reply was dropped. Keeping short exchanges together fixed this case. Run `npm run test:live` to check it again. Live output varies. Neither test estimates typical savings across users, generation cost or performance at scale.

## Connections

In chat try “Ola pracuje nad projektem Atlas”, “Projekt Atlas dotyczy robotyki” and “Ola lubi astronomię”. Approve each statement. Ask “Co wiesz o Oli?”, “A jakie zadania?” or “Who works on project Atlas?”. “Zapomnij, że Ola pracuje nad projektem Atlas” removes the link after approval. The tasks and other facts remain.

Each link is derived from an approved note. Account notes use the same encrypted notebook. The current plan provides project steps and matching future entries. A matching title is context, not evidence that someone will attend. Ordinary lookups use the immediate neighbourhood. Ask “Co łączy Olę z Markiem?” for a shortest path of up to four approved links. People, projects and topics are distinct. Common Polish name forms and a limited vocabulary of inflected topics work with and without accents. “Skąd to wiesz?” reads the supporting notes again. “Kogo może zainteresować projekt Atlas?” uses shared subject matter as a suggestion, never as proof of membership or acquaintance. No derived link is stored. It asks for a full name when a first name matches several people. Name inflections and relation phrases are limited to common forms. Use full names for precise matching.

## Reviewing older notes

Ask “Przejrzyj pamięć” or “Review my memory”. Tasky stores the date of the last approval with the plan. Older notes imported without a date keep an unknown date. A correction replaces the previous note after approval. Deleting a note also removes its date. By default only the current version is retained.

### Several facts in one message

“Ola to moja siostra i Ola lubi astronomię” offers two notes for a single review. Taskify recognises up to six supported statements about relationships, interests, work, home, preferences, a main goal or a habit. Clauses must each name their subject. A list of hobbies can stay together. If two statements replace the same fact, Taskify asks which is current. A message containing several new statements can also replace existing facts. The preview shows those replacements.

“Czy pamiętasz, jaki mam główny cel?” reads the approved entry. Say “Nie, chodziło mi o robotykę” immediately after the answer to propose a correction. This operation on the current main goal or habit removes earlier versions on approval. Say “Teraz mój główny cel to robotyka” to record a change instead. That keeps the previous value when history is on.

### Keeping previous versions

“Włącz historię pamięci” or “Enable memory history” offers to retain up to 500 replaced versions of supported preferences, interests, occupations, home cities, project decisions, main goals, habits and named relationships. History begins with subsequent approved replacements. A manual correction or erasure through Memory also clears the earlier versions for that topic. “Wyłącz historię pamięci” erases the archive after approval. Current notes and dated events remain. The account archive is inside the encrypted plan. Guest data stays in browser storage.

“My main goal is to learn robotics” and “Mój nawyk to wieczorny spacer” propose one current value each. Relationships are keyed by the person's name. A direct follow-up such as “And before that?” looks up the previous version again in the current plan. A missing version stays unknown. “Skąd to wiesz?” quotes the selected entry. “Co się u mnie zmieniło?” shows up to ten recent entries from changed topics and dated events.

An explicitly approved autobiographical event can have an occurrence date earlier than its approval date. Undated legacy notes keep an unknown date. The chronological view uses a per-plan in-memory index and shows at most the latest twelve matching rows. Earlier versions and dated events are excluded from ordinary model preferences. “Historia projektu Atlas” reads the approved decisions. “Pokaż moją oś czasu” also includes dated events. Taskify cannot reconstruct facts discarded before history was enabled.

After 90 days, a favourite, home city, occupation or preferred time needs confirmation. A past project deadline needs a new date. Multiple notes for one recognised fact require clarification. These notes stay visible for review and are excluded from planning preferences and model retrieval. A search in the memory panel can still find the original wording. Subject recognition uses specific Polish and English phrases and a small bilingual category list. Unrelated free text can still contradict another note.

Try “Mój ulubiony deser to sernik”, approve, then ask “What is my favourite dessert?” and “Skąd to wiesz?”. You can correct the fact in a new conversation. The approval date describes the saved note, not the date of the event it describes.

## Learning from draft choices

Enable Planning patterns in Memory or ask “Włącz analizę zadań” and approve. Existing users who already track completion times can repeat the command to opt in without erasing them. Ask “Czego się nauczyłeś?” or “What have you learnt?” to review choices. A proposed preference needs separate approval. An existing time preference takes priority.

Each eligible new draft contributes at most one decision. Only its day, activity type, broad time of day and outcome are kept. Edits, mixed periods, recurring, private and sensitive items are excluded. Undo restores the previous plan with its previous choices. The plan holds at most 40 decisions. Only the last 90 days count, and the next recorded decision removes older rows. Switching off Planning patterns clears these rows and completion statistics. Separately approved preferences remain editable in Memory.

## Limits

Account data lives on the local server. Guests use browser storage. No third-party memory service is required. The existing request-size limit still applies. A word-based search can miss paraphrases, especially across languages. Filters cannot recognise every private detail. Deployment, simultaneous editing on several devices and a production security review are separate work.
