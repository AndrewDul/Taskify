<p align="center"><img src="public/mark.svg" width="62" alt="Taskify logo"></p>
<h1 align="center">Taskify</h1>
<p align="center">A personal planner I’m building at <strong>DevDul</strong> for the days when everything needs to fit around everything else.</p>
<p align="center"><strong>Public release coming soon</strong> · Local development preview</p>
<p align="center"><a href="#meet-tasky">Meet Tasky</a> · <a href="#screenshots">Screenshots</a> · <a href="#how-it-works">Architecture</a> · <a href="#testing-and-evaluation">Results</a> · <a href="#local-setup">Local setup</a></p>

![Tasky changes just the second report session to high priority and leaves both entries open for review](docs/screenshots/change.webp)

I booked a meeting for tomorrow from 18:00 to 19:00. Then I asked Tasky to fit some work around it.

> Tomorrow, schedule two 45-minute work blocks for the report from 17:00 to 20:00 with a 15-minute buffer.

Tasky offered 17:00 and 19:15. Try “Change the second block to high priority” before saving. The first block, both breaks and the meeting stay in place.

## Why I built Taskify

I started with a list of tasks. It told me that I had a report to write, but I still had to work out when to write it. A lecture, a journey home and a change of plan could make the list feel out of date by lunchtime.

I wanted to describe my day in my own words, see what would fit and correct one detail without starting again. That last part has shaped a lot of the code. Taskify keeps a proposal separate from my calendar until I review it.

## Meet Tasky

<img align="right" src="public/tasky.png" width="138" alt="Tasky, my silver bear with a glass face">

Tasky is the silver bear sitting on the message box. Ask “When am I free for 45 minutes?” and follow up with “What about tomorrow?” Say “Open calendar” to keep the conversation beside your appointments. Select the bear to minimise that conversation or bring it back.

On the main chat screen, select Tasky for a focus session, a check-in or a little break. Give him a flower and he brings one back. You can drag him along the panel and watch him walk home.

<br clear="right">

Try the [step-by-step examples](docs/walkthrough.md) to see how the calendar, chat and memory work together.

## What Taskify can do

| Area | What works in the local preview |
| --- | --- |
| Today and calendar | Review the daily briefing, find a free slot, move an appointment, check overlaps and see overnight entries on both days. |
| Study and projects | Set durations in hours and minutes, see the end time, link tasks to goals and put one-off tasks in order. Review a plan across several days. |
| Changes of plan | Adjust a draft, cancel it or ask for overdue work to be spread over several days. The scheduler checks availability, existing commitments and supported dependencies. |
| Money and shopping | Set monthly income, fixed costs and a reserve. Track spending, bills, purchases and deposits towards savings goals in pounds. |
| Routines and focus | Set recurring reminders, use the focus timer and optionally record check-ins, study minutes and planning patterns. |
| Workspace | Organise groups into areas, choose a light or dark theme, search entries and review saved notes. Use the browser on desktop or mobile. |

**Available with setup** · Local accounts, email reminders, push notifications, cloud chat, local language models and neural memory search each have their own requirements. A browser reminder cannot set a phone’s system alarm.

**Still experimental** · Long conversations, several instructions in one message, automatic rescheduling across different daily windows and inferred preferences need review. Mobile integrations still need more testing on physical devices.

**Languages** · Settings offers English, Polish, Hindi, Romanian, Czech, Russian, German, Bulgarian, Lithuanian, Simplified Chinese, French, Spanish, Italian, Korean and Japanese. The workspace and conversation languages are separate. I test complex planning mainly in English and Polish. The other thirteen interface translations are machine-assisted and need human review.

## Screenshots

I used one fictional workspace in the English browser build. The conversation and proposals came from Taskify’s built-in local commands. These pictures show what works without a connected language model. Select a picture to inspect it at full size.

| 1 · Review the proposal | 2 · Check the saved day |
| --- | --- |
| [![Two work sessions with a gap for a meeting](docs/screenshots/draft.webp)](docs/screenshots/draft.webp) | [![The calendar with the saved sessions either side of the meeting and Tasky beside it](docs/screenshots/side.webp)](docs/screenshots/side.webp) |
| **3 · Plan three mornings** | **4 · Check the week** |
| [![A three-day illustration project awaiting approval](docs/screenshots/multi.webp)](docs/screenshots/multi.webp) | [![Light theme with the selected day and weekly calendar](docs/screenshots/week.webp)](docs/screenshots/week.webp) |

<details>
<summary>Daily briefing, tasks, linked goals, finances and memory</summary>

| Start the day | See the schedule |
| --- | --- |
| ![Tasky’s morning greeting and daily briefing](docs/screenshots/welcome.webp) | ![Schedule, priorities and progress](docs/screenshots/today.webp) |
| **Open tasks** | **Goals and linked work** |
| ![Open tasks by priority](docs/screenshots/tasks.webp) | ![Savings targets and linked report tasks](docs/screenshots/linked.webp) |
| **Monthly budget** | **Review what Tasky remembers** |
| ![Monthly income, spending and reserve](docs/screenshots/finance.webp) | ![Editable notes and optional planning patterns](docs/screenshots/memory.webp) |

</details>

<details>
<summary>Tasky’s shortcuts, gifts and phone layouts</summary>

![Tasky menu, focus, check-in and gifts](docs/screenshots/play.webp)

<p align="center">
<img src="docs/screenshots/phone.webp" width="36%" alt="Tasky cuddling a heart on a narrow screen">
<img src="docs/screenshots/mobile-day.webp" width="36%" alt="Today’s schedule in the light phone layout">
</p>

</details>

## How it works

I built the interface, planning rules, memory selection, model adapters, action checks and save flow. I use existing models for language and embeddings. I haven’t trained the underlying models.

```mermaid
flowchart TD
    UI["React workspace and Tasky chat"] --> Mode{"Cloud chat enabled with consent?"}
    Mode -->|Yes| API["Node session and revision checks"]
    API --> Context["Select context and include the full message"]
    Context --> CF["Cloudflare Workers AI · GPT-OSS 120B"]
    Mode -->|No| Rules["Local commands and planning state"]
    Rules -->|When connected and needed| Ollama["Ollama · Qwen3 or Bielik"]
    CF --> Check["Decode and check proposed actions"]
    Ollama --> Check
    Rules --> Check
    Check --> Reply["Reply, clarification or supported navigation"]
    Check --> Draft["Review, amend or cancel a proposal"]
    Draft -->|Approve| Save["Validate and save"]
    Save --> Guest["Guest browser storage"]
    Save --> Account["Node.js and SQLite account store"]
```

### AI and language models

| Path | When it runs | What it does |
| --- | --- | --- |
| Built-in planner | Available without an AI account, including the standalone build | Handles recognised commands, questions and follow-ups with local rules. It can ask for missing details and build drafts. Unfamiliar wording can fail. |
| GPT-OSS 120B | The configured cloud chat model, `@cf/openai/gpt-oss-120b`, on a paired server after explicit consent | Receives each submitted chat message first, including greetings, corrections and navigation. Returns a reply and optional structured actions. This route takes precedence over Ollama. |
| Qwen3 via Ollama | Optional local connection with cloud chat off | Handles eligible English conversation and new calendar drafts. I’ve tested the 4B Instruct route. The adapter also recognises selected 4B, 8B, 14B and 32B installations. |
| Bielik 4.5B Instruct via Ollama | Optional Polish companion to Qwen3 | Handles Polish conversation in the paired local setup. New structured drafts still go to Qwen3. |
| Multilingual MiniLM | Optional local encoder for signed-in memory search | Finds related notes by meaning. It produces vectors and does not write replies. |

The [cloud adapter](server/brain.mjs) checks allowed actions, references, dates, amounts and conflicts. It can retry malformed output once. If the request fails validation, the proposed changes stay out of the calendar. The user can edit and retry. A cloud failure doesn’t silently trigger a local command.

Navigation, themes and timers can respond immediately. A proposed schedule or budget change goes through review. Clicking **Save** or pressing Enter with an empty composer when approval is available is a local decision. The model has no database write operation. Device permissions and sensitive account actions still need direct interaction.

### Memory and context

I keep the current exchange, an unfinished draft and approved notes separate. Clearing the conversation drops its short-term state. A confirmed project decision can survive a reload. In **Memory** you can review, correct or forget it. Optional history can retain previous facts. Planning patterns are opt-in.

```mermaid
flowchart LR
    Q["Current question"] --> A["Active notes for this workspace"]
    A --> E["Exact names and links"]
    A --> S["MiniSearch spelling matches"]
    A --> V["Optional local MiniLM similarity"]
    E --> R["Prefer exact evidence and rank candidates"]
    S --> R
    V --> R
    R --> C["Selected context"]
    D["Recent turns, current view and draft"] --> C
    P["Relevant schedule and budget"] --> C
```

For cloud chat I limit recent history to 12 excerpts of up to 700 characters each, and notes to 6 that match the message. The calendar is reduced to the busy times of the next seven days, without titles. Names of entries, projects and own groups appear only when the message contains them, and an open draft is a numbered list. For titles, money or goals the model can ask the app [once per message](docs/cloud-chat.md#data-on-request). Single expenses and bills are never sent. The [context builder](server/brain.mjs) excludes private entries and medication. **The full message you type still goes to Cloudflare**, and details can reappear in recent history. The [local Ollama adapter](server/local-model.mjs) has its own context rules.

### System architecture and tools

| Part | What I use it for |
| --- | --- |
| [React and TypeScript](src/assistant.tsx) · Vite | Render the workspace, keep chat available beside a module and build the browser client. |
| [Shared TypeScript](shared/planner.ts) · [XState](shared/planning-session.ts) · Zod | Calculate occurrences, track planning turns and validate the stored plan. [Constraints](shared/constraints.ts) help place flexible work around fixed commitments. |
| [MiniSearch](shared/recall-index.ts) · [Python and ONNX](server/semantic.py) | Search spellings in memory and optionally rank related notes locally. |
| [Node.js](server/main.mjs) · [SQLite](server/plan-store.mjs) | Handle sessions, account revisions, encrypted plans and notebook pages. Nodemailer handles optional email delivery. |
| [Canvas](src/plush-play.ts) · [motion code](src/play-motion.ts) | Animate Tasky’s face, limbs and gifts against the measured positions of the controls. |
| Node test runner · Playwright · GitHub Actions | Test rules and persistence, exercise Chromium and run offline checks on Windows and Linux. |

## Engineering challenges and solutions

I used to check the reply in the chat window. Then Tasky told me a plan was saved and I couldn’t find the journey to university in my calendar. I started checking the draft, the screen and the saved data separately.

### I asked for a whole day and got one study session

I described breakfast, lectures, the library, the journey home and dinner. Tasky picked up the word *study* and asked for a deadline. Answering that question took me further away from the day I was trying to plan.

I changed the local planner to carry the ordered activities through questions about dates and times. I tested the same journey with [all 128 combinations of seven optional commas](docs/engineering.md#the-journey-had-to-start-before-the-lecture). In a separate [browser check](docs/engineering.md#a-whole-day-became-one-study-session), I changed the day halfway through, reviewed ten entries, saved them and checked all ten after a reload.

### I could open the calendar and then got stuck in it

In Polish, *włącz* means switch on and *wyłącz* means switch off. One extra letter reverses the instruction. I made the local controls check the exact verb before looking for a possible typo. Then I [tested six ways back to chat](docs/engineering.md#i-could-open-the-calendar-but-i-could-not-close-it), including a misspelt English command. Each time I checked that the panel actually closed.

### Why two simple commands used to fail together

Asking Tasky to close the calendar **and** switch to the light theme used to fail. I traced this to a limit in my own code. The decoder accepted one interface action at a time, and reversing the order changed which action survived. A reply can now carry an ordered list. The server checks all of it before anything runs. I [tested both orders](docs/engineering.md#two-commands-worked-separately-and-failed-together) in the decoder and in the interface. See [what Tasky can do through chat](docs/chat-operations.md).

<details>
<summary>More problems I ran into and how I tested the changes</summary>

| What I noticed | What I changed or checked |
| --- | --- |
| One exam correction risked moving another deadline | [Kept separate dates and daily availability](docs/engineering.md#a-project-and-an-exam-with-two-possible-dates) |
| My wake-up blocked the rest of my day | [Reused the alarm and showed draft entries separately](docs/engineering.md#my-alarm-was-blocking-my-own-day) |
| A question about Tasky brought up my appointments | [Separated help from reading the calendar](docs/engineering.md#asking-for-help-brought-up-my-appointments) |
| A date looked like a price | [Checked the words around each number](docs/engineering.md#a-calendar-date-looked-like-a-price) |
| A budget update created a task | [Checked the month, the amount in pence and the destination](docs/engineering.md#my-budget-became-a-task) |
| Two groups had almost the same name | [Kept spelling suggestions separate from permission to remove a group](docs/engineering.md#a-spelling-mistake-could-point-at-the-wrong-group) |
| The review had higher priority than the work it depended on | [Checked dependencies before moving missed work](docs/engineering.md#why-the-outline-had-to-come-before-the-review) |

</details>

[Read all nineteen investigations](docs/engineering.md), including how I handled changes to a draft, outdated memories, competing saves and Tasky’s sliding feet.

## Testing and evaluation

| Check | Observed result | What it tells me |
| --- | --- | --- |
| `npm test` | 365 tests passed in this local review | The covered rules, adapters, storage and animation checks passed. |
| `npm run test:memory` | 164 messages and 60 calendar entries. Input fell from 9,195 to 2,570 bytes excluding instructions. | This synthetic example kept the corrected evidence. It measures payload size. A [separate model run](docs/memory.md#a-reproducible-check) measured tokens. |
| Chromium | The browser suite includes 58 simulated cloud messages on each of two layouts, and one conversation from each of 77 scenario families. | It exercises the real action decoder and UI with a controlled transport. |
| [Scripted conversations](docs/cloud-chat.md#scripted-conversations) | 674 Polish and English conversations end in the expected plan. Two control sets were written after the code was frozen. On their first runs they passed 231 of 250 and 94 of 100. | The application handles these answers. It says nothing about how often a model gives them. |
| [Live check of the current version](docs/cloud-chat.md#first-live-result) | 40 fictional conversations with the real model. The automatic check passed 19. After reading every reply I count 15 as fully useful. | The model usually understood the request. The app refused its first answer in 29 of 49 messages, mostly over the format. This needs work before daily use. |
| [Replay of those answers](docs/answer-replay.md) | The current code meets every wish in 23 of the 40 conversations instead of 15, with 10 retries instead of 32. Eight conversations need the real model again. | Offline only. The answers come from the earlier instructions. |
| [Historical cloud evaluation](docs/cloud-chat.md) | Both turns passed in 228 of 500 fictional dialogues initially and 294 of 500 after decoder changes. | I replayed the same model outputs. The final single-message prompt has yet to face a fresh full run. |

The cloud benchmark grouped ten independent examples per request. A dialogue had to pass **both** turns. Dates, returning from search and editing several items were particularly difficult. Those results describe a specific benchmark. They can’t predict the success rate of an individual conversation. The [offline browser comparison](docs/dialogue-comparison.md) is a different experiment.

## Privacy and security

- Guest plans and approved notes live in browser storage for that origin. They are unencrypted. Guest data doesn’t migrate into a new account. Treat recovery exports as private.
- A local account uses a session cookie and a separate tab binding. Passwords use scrypt. The server encrypts plan contents and notebook pages with AES-256-GCM. Some account metadata, including email, is separate. Anyone with both the database and local key can read the encrypted data.
- Stale revisions are rejected. Keep the proposed edit or export it before reloading. Multi-device conflict recovery still needs field testing.
- Cloud consent covers the entire submitted message, which can contain financial or health details. Leave cloud chat off if you want to keep chat local. Never put credentials in chat.

## What I’m working on

I’m getting Taskify ready for public use. My first priorities are checking account isolation and recovery, protecting backups and making it clearer what leaves the device. I’m testing requests that combine several actions, changes to dates and corrections made halfway through a plan. I also want to catch cases where a convincing answer leaves something out.

**Next** · Review the extra languages with native speakers, repeat layout and reminder checks on real phones, test email delivery with a provider and measure costs before a hosted pilot. The [roadmap](ROADMAP.md) separates those checks from later work.

## Local setup

For the owner and authorised users, use Node.js 24 and npm. From the repository root run

```sh
npm ci
npm start
```

Open [Taskify on this computer](http://127.0.0.1:4173/) and keep the terminal open. Try the sample day or create a local account in **Settings**. No model is required. For Ollama, see [local setup and model selection](docs/local-assistant.md). For the consent flow see [cloud chat](docs/cloud-chat.md).

**Upgrading?** Stop older servers and back up the entire private `.taskify/` directory first. Notebook storage needs a matching server. Read [storage and upgrades](docs/memory.md#storage-and-upgrades) and the [Windows guide in Polish](START-PL.txt).

```sh
npm test
npm run test:memory
npm run build
npx playwright-core install chromium
npm run test:browser
```

After building, run `node scripts/audit-layout.mjs` to inspect layouts and motion in Chromium. It writes `artifacts/layout-audit.json`. With both local models installed, `node scripts/check-bilingual.mjs` reports missed phrase checks and exits with a failure if any are missed.

Live inference is opt-in and can consume quota. See [development and tests](CONTRIBUTING.md) before running it.

[Architecture](docs/architecture.md) · [Planning examples](docs/planning-turns.md) · [Local readiness](docs/local-readiness.md) · [UX review](docs/ux-audit.md) · [Change history](CHANGELOG.md) · [Windows and Linux checks](https://github.com/AndrewDul/Taskify/actions/workflows/planner.yml)

## Author and licence

[Andrzej Dul](https://github.com/AndrewDul) · **DevDul** · [Portfolio](https://dulandrew.com/)

Copyright © 2025–2026 Andrzej Dul. All rights reserved. Taskify is proprietary. The source is public for inspection. Read the [licence](LICENSE) before using the code, artwork or documentation. See [third-party notices](THIRD_PARTY_NOTICES.txt) for bundled dependencies.
