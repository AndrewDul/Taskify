<p align="center">
  <img src="public/mark.svg" width="68" alt="Taskify logo">
</p>

<h1 align="center">Taskify</h1>

<p align="center">
  A personal planner for the browser, built by <a href="https://github.com/AndrewDul">Andrzej Dul</a> under <strong>DevDul</strong>.
</p>

<p align="center">
  <a href="https://github.com/AndrewDul/Taskify/actions/workflows/planner.yml"><img src="https://github.com/AndrewDul/Taskify/actions/workflows/planner.yml/badge.svg?branch=main" alt="Windows and Linux checks"></a>
</p>

<img align="right" src="public/tasky.png" width="128" alt="Tasky, the silver bear">

Tell **Tasky** what you need to get done in English or Polish. It can fit work around appointments, break a goal into steps and remember how you prefer to plan. You can change a draft or cancel it before anything goes into your calendar.

**Local preview** · Taskify runs in your browser with a server on your computer. The built-in planner works without an AI account. The older GitHub Pages demo does not include this version.

<br clear="right">

Choose **Settings → Language** or **Ustawienia → Język interfejsu** to switch between English, Polish, Hindi, Romanian, Czech, Russian, German, Bulgarian, Lithuanian, Simplified Chinese, French, Spanish, Italian, Korean and Japanese. The setting belongs to this browser. The additional translations are machine-assisted drafts. Tasky's conversation language is separate. Advanced multi-day planning works in Polish and English. For a multi-day draft, try “Help me plan project North. Tomorrow sketch the garden, the day after tomorrow draw the gate, the following day paint the sky. I’m free from 9 to 16. Breaks every 45 minutes for 10 minutes.” Review each day before saving. See [how drafts and corrections work](docs/planning-turns.md).

## Keep the calendar in view

Tell Tasky “Open calendar” and then “Add a task tomorrow at 12”. Supply a title and review the proposal. The calendar changes after approval. Select the bear to hide or restore the input. Scroll the replies above the bear or say “Open chat” to revisit the full exchange.

Try “Reschedule overdue tasks from tomorrow over 3 days 9–17”. Tasky checks time windows, project dates and dependencies before proposing a change. See [how to check the result](docs/planning-turns.md).

## An evening with a deadline

You have a team meeting from 18:00 to 19:00 and a report to finish. You want a short break before and after the meeting.

> Tomorrow, schedule two 45-minute work blocks for the report from 17:00 to 20:00 with a 15-minute buffer.

![Example plan with report sessions at 17:00 and 19:15, a fixed meeting at 18:00 and two fifteen-minute breaks](docs/evening-plan.svg)

Tasky offers both slots. Try “Change the second block to high priority” before selecting **Save plan**. The meeting stays where it is.

## Set a study session length

Open **Study**, choose **New study** and set **Start time** to 14:00. Choose **4 h** and **Ends** shows 18:00. You can also enter hours and minutes separately. A session that crosses midnight shows **next day**. Leave the start time blank if you only want to plan how long to study.

The same controls work for tasks, events, habits and Tasky's drafts. With **Planning patterns** enabled, you can also record how long a completed one-off task or study session took. Clearing the actual duration leaves the planned length in place.

## Carry on a conversation

Try “Jutro muszę zrobić raport o 9 albo 10, potem pouczyć się ROS od 11 do 13, a potem przypomnij mi o spacerze”. Pick a start, supply the missing reminder time and adjust the draft with “Pierwsze na 8:30, drugie na 12:00”. Only the final approval changes the calendar.

Ask “When am I free for 45 minutes?” and follow up with “What about tomorrow?”. For a new study plan, try “Plan 90 minutes study ROS tomorrow with breaks”. Say “Just listen” to talk without creating a plan or “Use a friendly tone” to review a communication preference.

## What Tasky remembers

- **Your preferences.** Ask for shorter replies or one task at a time. Review the suggestion before saving it.
- **Project decisions.** Save a deadline, clear the chat and ask about that project later. You can edit or forget the note in **Memory**.
- **Planning patterns.** If you opt in, Tasky can notice when you tend to finish study sessions or which task you keep postponing. Try “Help me start” to find ten minutes for a first step.

The planner also has a calendar, recurring reminders, shopping lists and a spending tracker. A wake-up reminder in a browser does not set the phone's system alarm.

## Everyday Polish

Try “Chcialbym jutro pouczyc sie ROS od czternastej do osiemnastej”. The draft should start at 14:00 and last four hours. If tomorrow becomes unavailable, ask “Nie mam czasu jutro, rozloz zadania na kolejne trzy dni”. Review all changes before saving.

## Try a change of plan

Tell Tasky “Ola pracuje nad projektem Atlas” and “Projekt Atlas dotyczy robotyki”. Confirm each fact. After a reload ask “Co wiesz o Oli?”. You can review, correct or remove the original notes in Memory.

Try “Wypadło mi spotkanie jutro od 14:00 do 15:00”. Tasky offers to move overlapping one-off work or study sessions and shows the revised times before saving.

## Run locally

These instructions are for the owner and authorised users. Use Node.js 24 and npm. From the project folder, run

```sh
npm ci
npm start
```

Open [Taskify on this computer](http://127.0.0.1:4173/) and keep the terminal open. Start with the sample day or create an account in **Settings**. Guest data stays in that browser and does not transfer to a new account.

**Upgrading an existing installation?** Stop older servers and back up the entire private `.taskify/` folder before saving a plan. The new notebook format needs a matching version of the server. See [storage and upgrades](docs/memory.md#storage-and-upgrades).

Windows users can also follow the [Polish setup guide](START-PL.txt).

## How it works

React and TypeScript power the browser interface. Shared planning rules find free time and check proposals. A Node.js server stores account plans and notes in SQLite. On a paired server, Tasky asks for consent to send every chat message to GPT-OSS 120B on Cloudflare Workers AI. With cloud chat on, the model selects actions before any local command or Ollama handler. See [chat routing and live results](docs/cloud-chat.md).

To use a local model, start Ollama with a supported Qwen model and select **Settings → Tasky · Intelligence → Connect local AI · Ollama**. The local server accepts guests. See [local conversation and planning](docs/local-assistant.md) for Polish Bielik support, personal history, adaptive offers of help, measured journeys and task order. A signed-in account adds encrypted storage and optional semantic recall. See the [local readiness review](docs/local-readiness.md) for the scope of the checks and remaining limits.

Cloud chat works for guests and signed-in users. Consent covers the entire message, including any health or financial details, and selected context from the planner and conversation. Keep sensitive information out of those conversations. See [architecture and data flow](docs/architecture.md) for storage, privacy and model settings.

## Checks and results

After building, run `node scripts/audit-layout.mjs` to inspect layouts and motion in Chromium. The measurements go to `artifacts/layout-audit.json`. See the [interface review](docs/ux-audit.md). Run `node scripts/check-bilingual.mjs` separately with both local models installed. It reports the missed cases and exits with a failure if any phrase check fails.

```sh
npm test
npm run test:memory
npm run build
```

[GitHub Actions](https://github.com/AndrewDul/Taskify/actions/workflows/planner.yml) runs the offline checks on Windows and Linux. Live model tests are separate.

In one [reproducible memory test](docs/memory.md#a-reproducible-check) with 164 messages and 60 calendar entries, the model received **1,384 input tokens instead of 3,379**. It recovered both the corrected deadline and the priority. The 59% reduction applies to that example.

[Architecture](docs/architecture.md) · [Memory](docs/memory.md) · [Roadmap](ROADMAP.md) · [Change history](CHANGELOG.md) · [Development guide](CONTRIBUTING.md)

## Rights

Copyright © 2025–2026 Andrzej Dul (DevDul). All rights reserved.

Taskify is proprietary. The source is public for inspection. Please read the [licence terms](LICENSE) before using the code, artwork or documentation. The [third-party notices](THIRD_PARTY_NOTICES.txt) cover bundled dependencies.
