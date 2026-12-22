# How Tasky should remember a plan

A useful test is to agree on a deadline, talk about other things, correct the deadline and ask for a plan in a new conversation. Tasky should use the correction, respect existing appointments and ask about any missing details. Clearing a chat should leave only information the user chose to keep.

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

## What the planner learns

With Planning patterns enabled, Tasky looks at up to twelve eligible completed study sessions ordered by scheduled date. At least three check-offs and a 70% majority in the morning or evening trigger a question in Memory or in response to “What have you noticed?”. A check-off can happen hours after the work. The preference takes effect only if accepted. A one-off request overrides it. The median of at least three actual durations informs study length unless the user specifies a duration.

“What do I put off?” identifies a task moved at least twice. “Help me start” looks for a ten-minute gap today or tomorrow, including private appointments in the conflict check. The proposed task waits for confirmation. Switching learning off erases observations. Approved preferences remain editable in Memory.

## Limits

Account data lives on the local server. Guests use browser storage. No third-party memory service is required. The existing request-size limit still applies. A word-based search can miss paraphrases, especially across languages. Filters cannot recognise every private detail. Deployment, simultaneous editing on several devices and a production security review are separate work.
