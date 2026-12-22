# Working on Taskify

Start a branch for one user-facing change. If it depends on work under review, target that branch and state the dependency. Retarget to the default branch once the dependency lands.

1. Describe the scenario and the expected behaviour. Use an issue when the decision or investigation needs discussion.
2. Commit each working stage with its tests. Use a short, plain sentence in British English. Leave numbers, identifiers and generated labels out of commit messages.
3. Update the relevant guide and record trade-offs alongside the code. For memory changes, test corrections, forgetting, account isolation and what leaves the device.
4. Run `npm test` and `npm run build`. For changes to model context, use synthetic examples and compare both answer quality and input size. Keep live calls opt-in.
5. Review the staged files. Exclude local profiles, private data, logs, credentials and build output. Push the branch and open a pull request with results and limitations.

Keep the default branch and the published demo separate from work in progress. Review each change before merging. Use real contributions and give co-authors credit only for work they actually did.

## Automated checks

The planner workflow runs on pull requests and updates to the default branch. Windows and Linux jobs use Node.js 24, install from the lockfile, run the offline tests and synthetic memory comparison, then build the browser and standalone versions. The Windows profile test runs on Windows only. The workflow has read-only repository access and uses no provider credentials. Live AI tests remain manual.

If the live conversation fails, the test reports whether the provider was reached and whether the response contained structured data. A successful HTTP status alone does not prove that a proposal passed local validation. Keep the fixture fictional and check both the language and the proposed calendar entries.
