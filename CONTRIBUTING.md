# Working on Taskify

Taskify is a proprietary project by Andrzej Dul (DevDul). These instructions are for authorised development. See [LICENSE](LICENSE) for the terms that apply to the project.

For a bug report, describe what you expected, what happened and how to reproduce it with sample data. Leave out accounts, conversations, private calendars, screenshots with personal information and credentials.

## Review process

Keep one user-facing change together. For work that depends on an open pull request, state the dependency. When reviewing a stack, check the dependent change first and run the checks again on the combined version.

1. Describe the scenario and the expected behaviour. Use an issue when the decision or investigation needs discussion.
2. Commit each working stage with its tests. Use a short, plain sentence in British English. Leave numbers, identifiers and generated labels out of commit messages.
3. Update the relevant guide and record trade-offs alongside the code. For memory changes, test corrections, forgetting, account isolation and what leaves the device.
4. Run `npm test` and `npm run build`. For changes to model context, use synthetic examples and compare both answer quality and input size. Keep live calls opt-in.
5. Review the staged files. Exclude local profiles, private data, logs, credentials and build output. Push the branch and open a pull request with results and limitations.

Keep the published demo separate from work in progress. Review each change before merging.

## Dependency licences

When a bundled dependency changes, check its upstream licence, update the package list in [scripts/notices.mjs](scripts/notices.mjs) if necessary and run `npm run notices`. Review [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) alongside the lockfile. Check the browser build, the standalone file and any archive prepared for distribution.

## Automated checks

For local browser regression tests, build the app, install the matching Chromium with `npx playwright-core install chromium` if needed, then run `npm run test:browser`. The script uses a separate browser context, a temporary database and synthetic data. It does not use a live model.

These scenarios cover concurrent saves, account changes, date corrections, calendar dragging, actual study minutes, conflicts, reminder validation, shopping, bills, savings goals and memory. The memory check follows a correction through chat clearing, reload and deletion, then checks a renamed group, focus completion and project progress. The HTTP test checks simultaneous alert payloads without contacting a push provider.

The planner workflow runs on pull requests and updates to the default branch. Windows and Linux jobs use Node.js 24, install from the lockfile, run the offline tests and synthetic memory comparison, then build the browser and standalone versions. The Windows profile test runs on Windows only. The workflow has read-only repository access and uses no provider credentials. Live AI tests remain manual.

If the live conversation fails, the test reports whether the provider was reached and whether the response contained structured data. A successful HTTP status alone does not prove that a proposal passed local validation. Keep the fixture fictional and check both the language and the proposed calendar entries.
