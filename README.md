# Taskify by DevDul

Taskify is a browser planner. Type a goal in English or Polish and Tasky helps turn it into a plan you can review. Tasks, recurring reminders, projects, calendar exports and spending are available without a language model.

**Development preview.** The account server runs on your own computer. The older GitHub Pages demo does not run this server. Public hosting, production access controls and full phone testing are still outstanding.

## Run locally

Use Node.js 24 with npm. From the project folder run

```sh
npm ci
npm start
```

Open [Taskify on this computer](http://127.0.0.1:4173/). Keep the terminal running. Use `npm run serve` to serve a build again. Rebuild after changing the client.

1. Try the sample day or create a local account in Settings. Guest data belongs to this browser and origin. It does not move into an account when you sign in.
2. Try “My goal is to finish my portfolio” or “Zaplanuj naukę ROS do piątku”. Review the draft, change a time, then confirm or discard.
3. Open Memory to edit preferences, review goals or enable planning patterns. Clear chat leaves approved plans and notes in place.

See [START-PL.txt](START-PL.txt) for the Windows launchers, Polish examples and phone setup. The standalone HTML build works without the account server. Native phone experiments live in `mobile/`. Saving a wake-up reminder in the browser does not set a system alarm.

## How it works

- **Browser** · React and TypeScript in `src/`. The planner, conversation and memory controls share one plan.
- **Planning** · `shared/` holds the validation rules, local commands, scheduling, preferences and checks on AI proposals.
- **Server** · Node and SQLite in `server/`. The server binds to loopback. The default `.taskify/` folder contains account data and local keys. Keep it private. Anyone who can read the database and its key may read the plans.
- **Optional AI** · Local commands work immediately. A local Ollama model and Cloudflare Workers AI (GPT-OSS 120B) are optional. For Workers AI set server-only environment variables `CF_ACCOUNT`, `CF_TOKEN` and `CF_FREE_ONLY=yes` or use a paired Windows profile. Keep credentials out of browser code and Git. Verify the provider plan first. The flag records your choice and cannot enforce provider billing.
- **Cloud privacy** · Sign in and enable the cloud model in Settings to send prompts and selected planning context to Cloudflare. Filters can miss sensitive information. Keep private details out of AI conversations.

## Verify a change

```sh
npm test
npm run build
```

The default suite uses temporary data and simulated provider replies. The build runs TypeScript, Vite and standalone packaging. With a configured provider, `npm run test:live` sends a fictional conversation using the provider allowance. It is separate from the default suite.

## Tasky's memory

The [memory guide](docs/memory.md) covers design research, upgrading an existing account database, approved notes, opt-in learning and the measured token comparison. Stop older servers and back up the private data folder before upgrading. Older versions cannot read a migrated notebook.

Run `npm run test:memory` to check the long conversation offline. The optional `npm run test:memory:live` compares provider-reported input tokens and answers using fictional plans only.

## Development

Work in reviewable stages. Each pull request should explain the user-visible change, include the relevant checks and describe anything still unverified. Keep deployment separate from review. See [CONTRIBUTING.md](CONTRIBUTING.md).
