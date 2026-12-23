# Comparing Tasky conversations

Build the reference checkout with `npm run build`, keep a copy of its dist directory as
`artifacts/before-XVIII`, then build the candidate. Run `npm run test:dialogues -- --before`
and `npm run test:dialogues`. The runners serve each production build over loopback with a
synthetic guest session. They never request model credentials or read a real account.

There are fifty scenario families with ten parameter sets each. Each uses a fresh guest
plan, a fixed local Monday morning and Chromium. Half use phone emulation. The fixtures
exercise Polish, English and mixed prompts. The runner checks application state through
the composer, replies, previews, navigation and guest storage. It presses the review
button only for expected changes. Error cases simulate a network failure, a rate limit
and a broken JSON response. Results go to ignored JSON files in artifacts.

Use `--dev` for ten families or `--sample` for one example per family. These are
regression fixtures, not independent human conversations or a blind accuracy study.
The full baseline was visible during development. The model and account paths require
separate checks. Review differences per case, including losses as well as gains.
