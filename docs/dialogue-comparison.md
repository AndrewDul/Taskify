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
separate checks. Review differences per case, including losses as well as gains. Run
`node scripts/dialogue-report.mjs` after both complete. A test harness error invalidates
the comparison.

## Local comparison in December

| Browser check | Reference | Candidate |
| --- | ---: | ---: |
| Follow-ups and edits | 60/100 | 100/100 |
| Lists and compound titles | 50/100 | 100/100 |
| Memory and dated events | 54/80 | 80/80 |
| Overdue work | 30/80 | 80/80 |
| View changes | 40/60 | 60/60 |
| Review and cancellation | 50/50 | 50/50 |
| Simulated outages | 30/30 | 30/30 |
| Total | 314/500 | 500/500 |

Each device profile passed 157 cases before and 250 after. The median time for the
scripted input sequence went from 145 to 190 ms. The 95th percentile went from 443 to
465 ms. This includes browser automation, excludes reload and final confirmation, and
varies with host load. The builds were tested separately. An earlier candidate run with
parallel suites hit four browser timeouts and eight search failures. We corrected the
multi-word search and allowed more time for page loading. The final comparison had no
browser errors. The reference plan for two same-day tasks was corrected before recording
the final figures for both builds.

## Separate local model checks

After building, run `node scripts/check-model-planning.mjs` with a supported local
Ollama model. The check uses a temporary database and verifies the preview, a calendar
interruption, changed availability, a confirmed save and a mixed budget question.
The default browser suite uses a simulated response instead and tests the long prompt path.

In a separate Chromium probe we enabled the same local models for the two browser bundles,
using the current loopback server. The requests paired guitar and painting, drawing and
writing, and editing and subtitles. Each had two explicit durations and one free interval.
The reference showed no actionable preview in these three cases. The candidate created
three previews with the specified durations and breaks. Elapsed times for the candidate
ranged from about 11 to 18 seconds. The sample is too small to estimate general model
accuracy. Cloud calls, physical phones and production deployment were outside this run.

## Optional offline comparisons

- Run `scripts/compare-encoders.py` with the local semantic Python environment. It
  expects the installed MiniLM files and an experimental [E5 ONNX conversion](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78)
  in `artifacts/e5` as `model_quantized.onnx` and `tokenizer.json`. On sixteen synthetic
  retrieval queries, quantised MiniLM ranked the target first fourteen times and in the
  first five sixteen times. Quantised E5 managed six and twelve respectively. The probes
  use E5 prefixes. The two models need different rejection thresholds. Keep MiniLM
  as the default for now.
- Run `node scripts/compare-windows.mjs path-to-python` with OR-Tools 9.15 in an
  isolated environment. Both the planner and CP-SAT agreed on the feasibility of all
  one hundred combinations of two or three tasks, two fixed windows and a ten-minute gap.
  Thirty-three were feasible. This measures only that small scheduling problem.
  Neither experimental dependency is shipped with Taskify.
