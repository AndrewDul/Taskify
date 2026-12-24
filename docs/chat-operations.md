# What Tasky can do through chat

The [coverage table](format-coverage.md) lists every function with its action, for the present answer format and an experimental one.

This table covers cloud chat. The model returns named tools, the local server checks the whole list, and the app applies it. Local commands without the cloud have their own, smaller set in [local-assistant.md](local-assistant.md).

"Draft" means that nothing is stored until you press Enter in the empty message field or choose the button. Removals, forgotten notes and private reminders always need the button. "At once" applies to the view only and never changes saved data.

| Module | Operation | By hand | By chat | Details Tasky needs | Confirmation | Checked by |
| --- | --- | --- | --- | --- | --- | --- |
| All views | Open, switch, close, return to chat | Yes | Yes | Name, or a date for Calendar and Finance | At once | `turn-actions`, `check-chat-actions` |
| Calendar | Day, week, month, group filter, another date | Yes | Yes | Date, view, group | At once | `turn-actions`, `check-cloud-routing` |
| Calendar | Add, move, edit, remove an entry | Yes | Yes | Title and date. Current date when titles repeat | Draft | `turn-plans` |
| Calendar | Move a whole day, with exceptions | One by one | Yes | Day, minutes or new day, titles to keep | Draft | `turn-plans` |
| Calendar | Spread a blocked day over later days | No | Yes, from today to two days ahead | Day, number of days | Draft | `turn-plans` |
| Tasks | Open, Done and All lists | Yes | Yes | List name | At once | `turn-control` |
| Tasks | Add, rename, priority, length, repeat, notes, reminder | Yes | Yes | Title and the new value | Draft | `turn-control` |
| Tasks | Complete and reopen | Yes, at once | Yes | Title, day of a repeating entry | Draft | `turn-control` |
| Tasks | Order of dependent tasks | No | Yes | Both titles | Draft | `turn-plans` |
| Study | Add a session, split a workload before a deadline | Yes, one session | Yes | Total and session length, deadline, daily hours | Draft | `turn-plans` |
| Study | Focus timer: start, pause, reset | Yes | Yes | Minutes | At once | `turn-actions` |
| Health | Entries in the group, open the check-in | Yes | Yes | Title, date | Draft, scores only by hand | `check-chat-operations` |
| Health | Private reminder: add | Yes | Yes | Exact time from you | Draft, button and consent | `check-chat-actions` |
| Health | Private reminder: change or mark as taken | Yes | No | The model never sees private reminders | By hand | Limitation |
| Work, Personal, own groups | Entries, open, create, rename, move, remove | Yes | Yes | Group name, optional area | Draft | `turn-actions`, `turn-control` |
| Goals | Add a goal, change target or date, complete | Yes | Yes | Title, amount for savings | Draft | `turn-finance` |
| Goals | Add or withdraw savings | Yes | Yes | Amount in GBP | Draft | `turn-finance` |
| Goals | Projects and trips, linked steps, new deadline | Partly | Yes | Title, due date | Draft | `turn-control` |
| Finance | Income, fixed costs, reserve, prediction, any month | Yes | Yes | Amount in GBP, month | Draft | `turn-finance` |
| Finance | Expense: add, change, remove, "the last one" | Yes | Yes | Title and amount | Draft | `turn-finance` |
| Finance | Bill: add, pay, change one date or the rest | Yes | Yes | Title, amount, date | Draft | `turn-control` |
| Finance | Money left, lists, spending by group, effect of a purchase | Yes | Yes | Amount for a purchase | At once, calculated by the app | `turn-finance` |
| Shopping | Add, buy, change, remove | Yes | Yes | Title, optional price | Draft | `turn-control` |
| Shopping | Record a bought item as an expense | Asked after ticking | As a separate expense | Amount | Draft | Limitation |
| Routines | Alarm, habit, change a series | Yes | Yes | Exact time for an alarm | Draft | `turn-plans` |
| Routines | Move one date of a repeating entry | No | No | Tasky offers the whole series or a separate entry | None | Limitation |
| Reminders | Remind about something new, turn an alert on or off for an entry, list | Yes | Yes | Title, exact time | Draft | `answer-coverage`, `turn-plans` |
| Notifications | Browser, phone and email permission | Yes | Opens the window | Your own click | By hand | By design |
| Search | Search entries | Yes | Yes | Words | At once | `check-cloud-routing` |
| Memory | Remember, replace, forget, list | Yes | Yes | The fact | Draft, button to forget | `context-notes` |
| Settings | Theme, 15 interface languages, sidebar | Yes | Yes | Value | At once | `check-chat-operations` |
| Settings | Travel, breaks, planning patterns, suggestions | Partly | Yes | Minutes, on or off | Draft | `turn-control` |
| Workspace | Areas, visible sections, group type | Yes | Yes | Name | Draft | `turn-control` |
| Forms | Fields and buttons of an open form | Yes | Yes, with your literal wording | Field and value | As by hand | `check-chat-controls` |
| Undo | Undo the last saved change | Yes | Yes | None | Question | `check-chat-actions` |
| Tasky | Gifts and a walk | Yes | Yes | None | At once | `check-chat-operations` |
| Account | Sign in, sign out, export, delete, local model | Yes | Opens the window | Your own click | By hand | By design |

Entries marked "By design" stay manual because they need a password, a system permission or cannot be undone. Changing one date of a repeating entry would need a new field in saved plans, so it needs a separate decision.

A reply about something Tasky did comes from the app after the action, once the stored plan has been [read back and checked](answer-replay.md#from-proposal-to-proof). The model does not report results. Beside a draft the app shows only its questions, and an answer without any action gets a plain status unless the model marked it as talk. If a part of a message was not fulfilled, Tasky names it. A change that nobody asked for is left out of the draft.
