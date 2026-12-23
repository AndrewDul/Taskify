# Five things I learnt building Taskify

[Back to Taskify](../README.md) · [Development history](../CHANGELOG.md)

## A calendar date looked like a price

**The problem** · A long request about study and a project could produce a spending estimate.

**What I found** · I reduced the sentence to dates, durations and fragments of words. A number could reach the purchase path even when the request had nothing to do with money.

**What I changed** · I tightened the [finance checks](../shared/finance.ts) and gave longer [planning turns](../shared/planning-turn.ts) their own route in the local assistant. With cloud chat on, the model sees the message before local matching.

**Why I chose it** · A number on its own is weak evidence. The surrounding words and the unit matter.

**How I tested it** · I kept examples with dates, real prices, spelling mistakes and multi-day requests in [the planning tests](../test/planning-turn.test.mjs).

**The result** · The covered dates and word fragments no longer become purchase prices. A new problem surfaced while preparing the gallery. In one local request the words “I’m free” became part of the final task title.

**What still needs work** · I want to catch stray text and missing tasks when a message changes subject halfway through.

## A correction should change one block

**The problem** · A follow-up such as “the second one” can refer to an entry that doesn’t exist in the saved calendar yet.

**What I found** · I compared the open draft with the saved plan. Reconstructing a proposal from saved entries loses those temporary references.

**What I changed** · I keep the [planning session](../shared/planning-session.ts) separate and check the proposed changes against the actual plan. The [cloud decoder](../server/brain.mjs) can resolve supported pending entries. Invalid structures get one retry.

**Why I chose it** · I want to inspect, correct or discard the proposal without moving an existing meeting.

**How I tested it** · In the English browser build I placed a meeting at 18:00, requested two 45-minute sessions with a 15-minute buffer and raised only the second priority. I checked the [draft](screenshots/change.webp), saved it and [opened the calendar](screenshots/side.webp).

**The result** · The first session stayed at 17:00 with medium priority. The second started at 19:15 with high priority. The meeting remained in place. In a separate [cloud benchmark](cloud-chat.md), replaying stored responses after decoder changes raised complete passes from 228 to 294 out of 500.

**What still needs work** · Several commands can still fail together even when each works alone. The replay used existing output, so I still need a fresh model evaluation.

## Yesterday’s deadline kept competing with the correction

**The problem** · Old facts can look relevant even after a deadline has changed.

**What I found** · I compared the context built from a long conversation with a smaller selection. I checked which date survived, including after a fresh chat.

**What I changed** · I separated approved notes from chat, prioritised active facts and explicit links, and added spelling search and optional [local semantic retrieval](memory.md).

**Why I chose it** · Similar wording helps find a candidate. I want a reliable identity before replacing someone’s saved decision.

**How I tested it** · [The memory fixture](../scripts/check-memory.mjs) includes 164 messages and 60 entries. It checks the corrected deadline, the priority and an unrelated request.

**The result** · The smaller input contained the correction and left out the old date. The payload fell from 9,195 to 2,570 bytes before instructions in that example.

**What still needs work** · Indirect corrections and several preferences in a single sentence need more examples. Similarity can still suggest the wrong note.

## Two open tabs can disagree

**The problem** · A stale tab could try to overwrite newer work. It could also stay open when the user changed accounts.

**What I found** · A revision number alone cannot distinguish accounts that happen to be on the same revision.

**What I changed** · I check a per-session binding as well as the account revision. [Guest saves](../src/guest.ts) compare snapshots under a lock or an IndexedDB transaction.

**Why I chose it** · The stale edit is worth keeping. The user should be able to recover it before reloading.

**How I tested it** · [Chromium checks](../scripts/check-browser.mjs) edit the same guest plan in two tabs, switch accounts and simulate damaged guest data and server failure.

**The result** · The competing write was rejected and the pending form was retained. The account checks kept the workspaces separate.

**What still needs work** · I still need to exercise recovery on separate physical devices, interrupted connections and real backups.

## Tasky’s feet slid across the controls

**The problem** · Tasky shrank and bounced between buttons. During the climb he faced the viewer.

**What I found** · I inspected the poses frame by frame. The body moved while a supporting foot was still carrying weight.

**What I changed** · I measure the [actual buttons](../src/tasky-play.tsx), keep the supporting foot in place, bend the limbs and [draw the back of the bear](../src/plush-play.ts) during the climb.

**Why I chose it** · A button can move when the keyboard opens. Measuring it lets the gesture follow the layout while the user keeps typing.

**How I tested it** · [Motion tests](../test/play-motion.test.mjs) sample the steps at three widths. [Browser tests](../scripts/check-tasky-play.mjs) check the canvas, pointer and touch input, reduced motion and the return to the seat.

**The result** · The supporting paw stayed planted in the sampled frames. Both climbs showed the back of Tasky’s head. The chat kept the typed text.

**What still needs work** · I need to measure frame timing and battery use on a wider range of phones. The current bear uses a textured Canvas rig with a limited range of views.
