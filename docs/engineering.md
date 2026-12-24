# What went wrong while I was building Taskify

[Back to Taskify](../README.md) · [Development history](../CHANGELOG.md) · [Model evaluation](cloud-chat.md)

I could open the calendar by asking Tasky. Then I tried to close it. The bear told me he didn’t understand. That was a much more useful test than asking him to open it another ten times.

I now check what happens **after** the reply. Which page is visible? What does the draft contain? What survives a reload? Those questions helped me find three different ways for a perfectly plausible answer to leave me with the wrong day.

The examples below use sample data. I’ve shortened the requests and written them in English. Several of the original regression tests are in Polish. The local planner and the cloud model can take different routes, so I’ve named the route where it matters.

| If you’re interested in… | Start here |
| --- | --- |
| Understanding a long message | [One day](#a-whole-day-became-one-study-session) · [Several days](#a-project-and-an-exam-with-two-possible-dates) · [Dates and prices](#a-calendar-date-looked-like-a-price) |
| Getting the timing right | [Travel](#the-journey-had-to-start-before-the-lecture) · [Clashes](#my-alarm-was-blocking-my-own-day) · [Missed work](#why-the-outline-had-to-come-before-the-review) |
| Controlling the app | [Closing the calendar](#i-could-open-the-calendar-but-i-could-not-close-it) · [Help and privacy](#asking-for-help-brought-up-my-appointments) · [Several commands](#two-commands-worked-separately-and-failed-together) · [Budgets and goals](#my-budget-became-a-task) · [Similar names](#a-spelling-mistake-could-point-at-the-wrong-group) |
| Keeping the right state | [Editing a draft](#a-correction-should-change-one-block) · [Memory](#yesterdays-deadline-kept-competing-with-the-correction) · [Two tabs](#two-open-tabs-can-disagree) |
| Giving Tasky some weight | [Walking and climbing](#taskys-feet-slid-across-the-controls) |

## A whole day became one study session

**The problem** · I described a morning routine, lectures, time in the library, the journey home and dinner. Tasky asked when my assignment was due. When I answered with a day, I got a single study session. By then the question itself had pushed the conversation in the wrong direction.

**What I found** · I tried the same day with and without punctuation. The mention of studying was enough to send the local planner towards a deadline question. I also tried asking for a day without listing any activities. That could produce a proposal before I had told Tasky what I wanted to do.

**What I changed** · I gave the [day planner](../shared/day-story.ts) a place to keep the date, the ordered activities and the questions still open. A bare request can now start a conversation. When I answer a question about an hour or switch to tomorrow, the planner can carry the other steps forward.

**Why I chose it** · If I say “tomorrow” halfway through planning, I expect to move the day I just described. Asking me to repeat it makes it very easy to lose another detail.

**How I tested it** · In [Chromium](../scripts/check-day-story.mjs) I started with a time that had already passed, changed the day, clarified an evening hour and checked storage before approving anything. I then compared all ten titles and times, reloaded and asked what was planned. Finally I reported two missing activities, one of which was already there.

**The result** · The test showed ten cards for review. After approval, all ten entries were present, from the 08:00 start to the 22:30 end of day. The follow-up offered only the missing shopping trip. Dinner stayed in the calendar once.

**What still needs work** · A complete-looking list can still omit something. A private reminder needs its own details. I don’t count an end-of-day task as proof that a reminder was set.

## The journey had to start before the lecture

**The problem** · “I have a lecture at eight. It takes me 25 minutes to get there.” I mentioned the journey second, even though it had to happen first. A course number nearby gave the planner another number to interpret.

**What I found** · Sentence order and time order had to be handled separately. I could make the same day work or fail just by moving a comma. An evening time written as 10:15 also needed a decision about which half of the day I meant.

**What I changed** · I linked the outward journey to the appointment, worked backwards from its start and kept the travel time available for the return. I added a question for an uncertain bedtime. On the [cloud path](../server/brain.mjs), a supported “after” instruction can also place the next activity at the end of the previous one, including across midnight.

**Why I chose it** · There’s enough information to calculate a 07:35 departure. Guessing whether I meant 10:15 or 22:15 is a different decision.

**How I tested it** · I took eight clauses and switched each of the seven commas on and off. That gave me [128 punctuation variants](../test/day-commands.test.mjs) of one local request. I also put an existing appointment at 07:40 and tried correcting the bedtime to 23:45.

**The result** · After clarification, all 128 variants produced the same seven entries. The journey ran from 07:35 to 08:00. Lectures ended at noon. The return trip started at 18:00 and dinner at 18:25. With the extra appointment, the planner flagged the journey.

**What still needs work** · These are variations of one story. They say little about unfamiliar wording, traffic or a return journey that takes twice as long.

## A project and an exam with two possible dates

**The problem** · I wanted to build a game over several days and fit revision around it. In one message I gave a different job for each day, a late finish, regular breaks and two possible dates for an exam. Asking about the date was reasonable. Losing the rest of the plan while I answered was expensive.

**What I found** · There were three separate questions. Which work belongs to which day? Which hours are actually free? Which deadline am I correcting? A single date shared across the conversation couldn’t answer all three.

**What I changed** · The [multi-day planner](../shared/planning-turn.ts) keeps the pending request while I clarify a date. The [agenda](../shared/agenda.ts) tracks time windows by day and links corrections to the relevant deadline. I check the revised plan against existing entries before offering it again.

**Why I chose it** · If two exams are on the calendar, “move it to the tenth” is ambiguous. Naming the subject gives me enough information to change one date and keep the other.

**How I tested it** · I tried [a request longer than 1,200 characters](../test/planning-turn.test.mjs) with spelling mistakes, fourteen extra list items, a change of year and a corrected deadline. I also [changed only the second day](../test/agenda.test.mjs) of a plan with two separate windows on the first.

**The result** · I checked that the final list item and the dialogue work survived and that the corrected date fell in January. In the separate availability test the starts changed from 08:00, 16:00 and 13:00 to 08:00, 16:00 and 14:00. The first day stayed intact.

**What still needs work** · I checked specific entries in the long list. I still need to compare every requested detail with every output across more writing styles.

## My alarm was blocking my own day

**The problem** · I already had a wake-up in the calendar. When I described the day from the beginning, Tasky said the wake-up wouldn’t fit. When I looked for the journey to university, I couldn’t see it. I had no easy way to tell whether it had been dropped, blocked or saved somewhere else.

**What I found** · The planner could treat an existing wake-up as a competing appointment. A separate problem was that an unfinished day lived in chat while the calendar showed saved entries. The two screens were giving me different parts of the answer.

**What I changed** · I let the [day planner](../shared/day-story.ts) reuse a matching wake-up and show genuine overlaps for review. I added a separate draft preview in the calendar. From the [conversation](../src/assistant.tsx) I can look at another date and return to the proposed day. An ordinary proposal can be approved with Enter in an empty message box or dismissed with Escape.

**Why I chose it** · Moving somebody’s existing appointment to make a new plan fit would hide the conflict. Showing both lets me decide whether I can accept the overlap.

**How I tested it** · In [the browser](../scripts/check-chat-controls.mjs) I checked the saved count before review, looked for the journey in the draft, switched to Thursday and back, approved the plan and reloaded. A [separate test](../test/chat-controls.test.mjs) checks that the name of a private clash stays hidden.

**The result** · One wake-up remained. The journey appeared at 07:35, the existing class survived and the draft marker disappeared after saving. I could still find the lectures after a reload.

**What still needs work** · An approved overlap can still be impractical. I want the review to explain the cost of each alternative when there’s no free slot.

## I could open the calendar but I could not close it

**The problem** · After asking Tasky to open the calendar, I tried to hide it, switch it off and go back to chat. I even switched languages. Sometimes an instruction to open the calendar sent me straight back to chat.

**What I found** · The Polish words *włącz* and *wyłącz* differ by a single letter. After removing accents they’re still just one edit apart. A spelling correction could reverse a perfectly good command. I also found that a pending question could consume a request to look at another screen.

**What I changed** · In [local navigation](../shared/control.ts), I check an exact opening verb before trying a close spelling. I map a request to hide a module to the Tasky page. I keep a compact conversation beside the open view, so I can ask for a change without leaving the calendar. In cloud chat I gave the model an explicit return action and made the [decoder](../server/brain.mjs) ignore a redundant return tacked onto the end of a response.

**Why I chose it** · A friendly “Back to chat” is only useful if the calendar actually disappears. I need the screen state to agree with the words.

**How I tested it** · I [opened a module before every attempt](../scripts/check-day-story.mjs) and waited for its panel to disappear. I included a misspelt English calendar, Polish without accents and a transposed letter. I also [checked a negative request](../test/day-story.test.mjs) asking Tasky to leave the calendar open.

**The result** · The six local browser cases returned to chat, including one from Study. I also checked the Polish command to hide the calendar directly. A request to leave it open produced no close action.

**What still needs work** · The cloud benchmark exposed a harder sequence. After a search, none of the 20 conversations in the return-to-chat family passed both checks. That result belongs to the [recorded batch trial](cloud-chat.md). I need a fresh run against the current single-message instructions.

## Two commands worked separately and failed together

**The problem** · I could go back to chat. I could switch to the light theme. When I asked for both in one sentence, Tasky could reject the proposal and then explain the failure as if I had booked two meetings at once.

**What I found** · I tested the model’s proposed actions directly. The [decoder](../server/brain.mjs) can collect several scheduled entries. Opening a page, setting a theme, starting a timer, searching and opening a form all compete for **one** interface action in a reply. There was no clash in the calendar.

**What I changed** · I moved interpretation to the model first for consented cloud chat. At first I only dropped a needless return to chat at the end of a reply, which also dropped a deliberate one. Now a reply carries an [ordered list of interface actions](../server/turn.mjs). The server checks every action before the browser receives any of them. Two different themes, or a page that does not exist, stop the whole list.

**Why I chose it** · If Tasky opens Study and immediately returns to chat without being asked, the page seems to have failed to open. A return to chat is therefore redundant only after a module was opened in the same reply. After a theme, a timer or a new draft it is a request of its own.

**How I tested it** · I passed these combinations directly to the decoder with a blank plan and a fixed date. This isolates the application’s behaviour from the model’s choice of words.

| Proposed actions in order | What I observed |
| --- | --- |
| Return to chat | Tasky became the target page. |
| Switch to light mode | The light theme was selected. |
| Return to chat, then switch to light mode | Before: the reply was rejected. Now: both happen. |
| Switch to light mode, then return to chat | Before: only the theme changed. Now: both happen. |
| Open Study, then return to chat | Study stays open. |
| Return to chat, then use a theme that does not exist | Nothing changes, and the message can be edited and sent again. |
| Open Calendar, draft 30 minutes of writing at 09:00, then 25 minutes of reading | One calendar action and two proposed tasks at 09:00 and 09:30. |

**The result** · Closing a module and changing the theme work in either order, with one request to the model. The [browser check](../scripts/check-chat-actions.mjs) reads the theme, the open module and the stored plan on desktop and phone sizes. An open form keeps its text when only the theme changes. The [decoder tests](../test/brain.test.mjs) also cover a change to one unsaved journey, consecutive tasks across midnight and invalid actions. In a [separate live check](cloud-chat.md), four travel and lunch entries survived a reload.

**What still needs work** · These checks use scripted answers. I still need a fresh run with the real model to see how often it returns both actions. One view fits on the screen at a time, so a request for two modules opens the last one and says so.

## Asking for help brought up my appointments

**The problem** · When I asked what Tasky could do, I got a list of appointments instead. When I did want a summary of tomorrow, Tasky sometimes asked me to rephrase it.

**What I found** · I needed to separate two questions that both mention planning. One asks about Tasky’s abilities. The other asks to read a particular day. I also needed to distinguish a complaint about an omission from an instruction to create a task with the complaint as its title.

**What I changed** · I gave the [local conversation handler](../shared/day-story.ts) separate responses for capability questions and day summaries. A report of missing activities can ask for the date, compare the list with that day and suggest what is missing.

**Why I chose it** · Someone asking for help may be showing the screen to another person. A list of appointments can reveal more than they meant to share.

**How I tested it** · I [put a normal event, a private entry and a medication reminder on the same day](../test/day-story.test.mjs). I asked about the day, then tried Polish and English questions about Tasky.

**The result** · The day summary included the ordinary event and masked the private names. The capability replies listed none of the three titles and proposed no changes.

**What still needs work** · This check covers local replies. With cloud chat enabled, the full message I type still leaves the device, even when it includes something private. I explain that distinction in the [privacy notes](../README.md#privacy-and-security).

## My budget became a task

**The problem** · I asked to change a monthly budget and got a task. I tried to set a savings target and saw a generic save message. When I opened Goals there was nothing useful to check.

**What I found** · “Set” can introduce a task, a budget amount or a goal. A saved title containing a pound sign tells me very little about whether the right value changed. I had to look at the destination and the stored amount.

**What I changed** · I separated the [local money commands](../shared/direct-commands.ts) and [planner changes](../shared/tasky.ts). In Taskify, setting the monthly budget updates income from that month until the next change. The reserve and fixed costs have their own fields. A savings goal has a target in pence. Creating the target doesn’t record a deposit. A study entry and a named group also have their own destinations.

**Why I chose it** · I wanted to be able to cancel a change, open Finance and see exactly the same numbers as before. A successful save should be visible in the module I asked for.

**How I tested it** · I [cancelled a budget edit with Escape](../scripts/check-chat-controls.mjs), compared the stored plan, then approved £850 and checked Finance. I created a £690 goal, added entries to Health, Study and a named group and checked the destinations after reloading. I also [tested £850.25](../test/chat-controls.test.mjs) with a decimal comma and a misspelt currency.

**The result** · The monthly test stored 85,025 pence, preserved the earlier month and added no task. The separate browser check showed the savings target in Goals.

**What still needs work** · A follow-up like “make it three thousand” needs a clear reference to the figure being edited. The tests above check explicit amounts and destinations. They don’t settle every short follow-up.

## A spelling mistake could point at the wrong group

**The problem** · If I mistype a page name, I usually want Tasky to help me find it. If I mistype a group name while asking to delete it, picking the closest match could change the wrong project.

**What I found** · A group can even have the same name as a misspelt built-in page. The local test uses a group called *Gols*. Without that group the same word is a plausible request for Goals.

**What I changed** · I check [existing names](../shared/control.ts) before falling back to a similar page. For [group removal](../shared/workspace.ts) I require an exact, unambiguous target and a review. If I remove a group, I move the entries to Personal and keep their identities.

**Why I chose it** · Opening the wrong view is easy to reverse. Deleting the wrong group would take more work to put right.

**How I tested it** · I [created two groups](../test/day-commands.test.mjs) called Studio 7 and Studio 8, with a task in one depending on a task in the other. I tried a partial name, both names together, a negative command and the exact name.

**The result** · Only the precise removal went to review. After approval the first entry belonged to Personal and the second still referred to it. The other group stayed in place.

**What still needs work** · A safe refusal can still be frustrating. I want to make it easier to compare close names without turning a suggestion into permission to delete anything.

## Why the outline had to come before the review

**The problem** · I lost a day and wanted to move the unfinished work. A high-priority review depended on a lower-priority outline. Moving the review into the first gap would put it ahead of the work I needed to do first.

**What I found** · The list was in the opposite order to the dependency. A private appointment also occupied part of the first morning. It had to block that time without giving away its title.

**What I changed** · I made [rescheduling](../shared/continuity.ts) check project dates, dependencies, available hours and existing commitments together. When I move an entry I retain its identity, so that the project still points to it.

**Why I chose it** · I would rather see the original plan and a question about the deadline than discover that half the work had shifted into an impossible week.

**How I tested it** · I [put the review first in the input](../test/repair-turns.test.mjs), restricted the mornings to 09:00–11:00 and reserved the first half hour for a private event. I then tried a tighter window and a deadline before the first available morning.

**The result** · The outline started at 09:40 on 2 March. The review followed on 3 March. The saved project still had three entries and the project summary kept the private title out. Neither impossible version produced a change.

**What still needs work** · This check covers linked one-off work. It doesn’t prove that every recurring routine or project with several competing deadlines can be rearranged safely.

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

## Tasky reported a reminder that would never ring

**The problem** · I said the laundry was done and asked for a reminder about a parcel. The reply said that the reminder was set. The entry had the right hour and no alert.

**What I found** · The app removed success claims with a list of phrases, and this one was not on it. The confirmation after a save only proved that the plan had changed. A lost answer from the server also left a saved plan looking like a failed one.

**What I changed** · Each approved draft becomes a [list of conditions](../shared/outcome.ts). The app checks them against the plan read back from storage and builds the message from the result. A reminder is now its own tool. The server confirms a repeated save without writing it twice.

**Why I chose it** · A longer list of phrases would always miss the next one. The stored plan cannot be talked into anything.

**How I tested it** · I [replayed 89 recorded answers](answer-replay.md#replaying-the-recorded-answers), damaged the answers of 674 older conversations and [cut the connection](../scripts/check-confirmations.mjs) after the server had saved.

**The result** · Every save in the replay and in the scripted conversations was proven. The recorded parcel conversation still ends without an alert, but Tasky now says so.

**What still needs work** · The new instructions have not met a real model yet. A wish that the model leaves out of its own list can still go unnoticed.

## The draft looked right and meant something else

**The problem** · I asked for a goal and got a task. I asked to be reminded at five and the entry moved to five without an alert. A lunch at 17:00 was drafted for 15:00, and the sentence beside it still said 17:00.

**What I found** · The app checked that every wish had an action. It did not check what the action did. The right hour in the message of the model was enough to hide the wrong one in the draft. After a save, a new group or a changed income outside the draft was not noticed either.

**What I changed** · Each wish is now compared with [the result of its own action](../server/intent.mjs). The words of the model no longer count as evidence, and [only the app reports results](../server/speech.mjs). Every field of the plan has [a rule](../shared/plan-rules.ts) for what one approval may change.

**Why I chose it** · A longer list of phrases or of numbers would pass the same mistakes in other words. The draft and the stored plan can be compared exactly.

**How I tested it** · I wrote [one hundred hard cases](../scripts/integrity-cases.mjs) after freezing the code, a second set after the fixes, and [pairs of right and changed actions](../test/integrity-generated.test.mjs).

**The result** · The first run stopped 89 of 100, the earlier version 21. After fixing the causes the second set passed 42 of 43 at once.

**What still needs work** · If the model misreads a wish and then acts on the same reading, the app sees no contradiction. Only the draft shows it. I want to compare native tools before relying on this list.

## One wish could change more than it asked for

**The problem** · I asked to remove one task and the draft removed the whole day. A request for dinner also changed my income. When the first answer was refused, the second one left out the list of wishes and passed.

**What I found** · Every wish had an action, but not every action had a wish. The table of similar tools let one entry stand for a day. The retry was judged alone, without the wishes it had to repair.

**What I changed** · Each operation now has a [scope that no other action may exceed](../server/intents.mjs), and a change without a reason in the message is left out. The wishes of a refused answer stay in force. Two readings of the same words become a question.

**Why I chose it** · Approving a draft is only safe when it holds nothing unexpected. The scope of an operation is known to the app, so the model does not have to be right about it.

**How I tested it** · [Varied cases](../scripts/scope-cases.mjs) add removals, amounts, settings and notes that nobody asked for. [Browser checks](../scripts/check-confirmations.mjs) approve the drafts and reload the page as a guest and with an account.

**The result** · The first run of the new cases passed 32 of 34, the earlier version 15. One of the two failures was a fault of the check, the other a removal named in another language.

**What still needs work** · A single wish still comes without a list, so its kind is not checked. The [planned comparison](answer-formats.md) uses one contract for every wish.

## The right hour let a wrong entry through

**The problem** · I asked for lunch at 17:00, and a training at the same hour joined the draft. An income of £500 also became a reserve of £500. "Remove the laundry tomorrow" could remove the report of tomorrow as well.

**What I found** · All three had one cause. A day, an hour or an amount that matched the message counted as a reason for a change. A value can show that something is wrong, but it does not say what the person wanted.

**What I changed** · [One piece of the message now justifies one change](../server/intent.mjs). Once the lunch has used 17:00, nothing else can refer to it. An erasure needs a name or a wish. The same rules serve both [answer formats](answer-formats.md), the present list and experimental native tools.

**Why I chose it** · A plan often needs travel or a break that nobody spelled out, so blocking every extra entry would make Tasky useless. The app allows what the rest of the plan explains and points out what it does not.

**How I tested it** · I gave [24 frozen conversations](../scripts/format-cases.mjs) right answers through the interface and [wrong ones](../test/format-cases.test.mjs) in both formats. I also started the [Windows package](../scripts/check-package.mjs) outside the repository.

**The result** · None of 646 wrong answers changed more than the request, except for ideas inside a requested plan, which Tasky points out. The first runs found four further gaps, such as a wish in words that I never wrote.

**What still needs work** · All these answers were written by hand. Only a run with the real model can show which format it handles better.

## Tasky’s feet slid across the controls

**The problem** · Tasky shrank and bounced between buttons. During the climb he faced the viewer.

**What I found** · I inspected the poses frame by frame. The body moved while a supporting foot was still carrying weight.

**What I changed** · I measure the [actual buttons](../src/tasky-play.tsx), keep the supporting foot in place, bend the limbs and [draw the back of the bear](../src/plush-play.ts) during the climb.

**Why I chose it** · A button can move when the keyboard opens. Measuring it lets the gesture follow the layout while the user keeps typing.

**How I tested it** · [Motion tests](../test/play-motion.test.mjs) sample the steps at three widths. [Browser tests](../scripts/check-tasky-play.mjs) check the canvas, pointer and touch input, reduced motion and the return to the seat.

**The result** · The supporting paw stayed planted in the sampled frames. Both climbs showed the back of Tasky’s head. The chat kept the typed text.

**What still needs work** · I need to measure frame timing and battery use on a wider range of phones. The current bear uses a textured Canvas rig with a limited range of views.
