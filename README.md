# aem-eds-boilerplate-sync

> Dependabot for Adobe AEM Edge Delivery boilerplate. Keeps your fork in sync with `adobe/aem-boilerplate`.

![Node 22](https://img.shields.io/badge/node-%3E%3D22-blue)
![License](https://img.shields.io/badge/license-Apache%202.0-lightgrey)

---

## What This Does

Most EDS sites fork `adobe/aem-boilerplate` to start. Adobe ships fixes upstream — performance improvements in `scripts/aem.js`, ESLint config updates, default block fixes — but most forks never sync.

This agent watches your fork against upstream and:

1. Detects when `adobe/aem-boilerplate` has new commits since the last sync.
2. For files marked `auto_overwrite` (like `scripts/aem.js`), opens a PR with the upstream version.
3. For files marked `tracked` (commonly customized files), opens an issue with a diff for human review.
4. Uses GitHub Models to summarize what changed in plain English.

The agent never auto-merges. Every sync is a PR or issue with a human in the loop.

---

## Why This Matters

`scripts/aem.js` is the core EDS library. Adobe explicitly tells projects to never modify it. But forks that don't sync miss:

- Performance improvements that ship in the boilerplate
- Security fixes
- Bug fixes for known issues
- Compatibility with new EDS features

Without an automated nudge, that file rots in every fork.

---

## How It Works

```mermaid
flowchart TD
    A([Trigger: weekly schedule, manual]) --> B[Fetch latest upstream SHA]
    B --> C{New commits?}
    C -->|No| D([Done])
    C -->|Yes| E[Compare each tracked file]
    E --> F{Local matches upstream?}
    F -->|Yes| G[Skip — already in sync]
    F -->|No, auto_overwrite| H[Apply upstream → open PR]
    F -->|No, tracked| I[Open issue with diff]
    H --> J[GitHub Models summarizes change]
    I --> J
    J --> K[Save sync state]
```

---

## Setup

Clone this repo, then run the installer pointing at your EDS repo:

```bash
git clone https://github.com/neeraj10raja/aem-eds-boilerplate-sync
cd aem-eds-boilerplate-sync
node scripts/install.js --target /path/to/your-eds-repo
```

This copies into your EDS repo:

```text
boilerplate-sync/
boilerplate-sync.config.json
.github/workflows/boilerplate-sync.yml
.github/boilerplate-sync-state.json
```

---

## Configuration

```json
{
  "upstream_repo": "adobe/aem-boilerplate",
  "upstream_branch": "main",
  "auto_overwrite_files": [
    "scripts/aem.js"
  ],
  "tracked_files": [
    ".eslintrc.js",
    ".stylelintrc.json",
    "404.html",
    "head.html",
    "scripts/scripts.js",
    "scripts/delayed.js",
    "blocks/header/header.js",
    "blocks/header/header.css",
    "blocks/footer/footer.js",
    "blocks/footer/footer.css"
  ],
  "ai_summary_enabled": true,
  "model": "gpt-4o"
}
```

| Field | Description | Default |
|---|---|---|
| `upstream_repo` | Source repo `owner/name` | `adobe/aem-boilerplate` |
| `upstream_branch` | Source branch | `main` |
| `auto_overwrite_files` | Files where local diff opens an auto-fix PR | `["scripts/aem.js"]` |
| `tracked_files` | Files where local diff opens a review issue | EDS standard files |
| `ai_summary_enabled` | Use GitHub Models to summarize diffs | `true` |
| `model` | GitHub Models model ID | `gpt-4o` |

---

## Governance Notes for Enterprise Teams

**AI summary opt-out.** When `ai_summary_enabled` is `true` (default), drifted file contents (your local version + upstream version) are sent to GitHub Models for categorization. Customized `head.html`, `header`, `footer`, or `scripts/scripts.js` may contain client-specific implementation details. Review your `tracked_files` list and disable AI summary if any tracked file is sensitive:

```json
{ "ai_summary_enabled": false }
```

Diagnosis still runs without AI; the PR/issue body just won't include a category/risk classification.

**Path validation.** All paths in `auto_overwrite_files` and `tracked_files` are validated to be repo-relative (no `..`, no absolute paths, no backslashes). Invalid paths cause the agent to fail fast with a clear message.

**State semantics.** The agent tracks two SHAs in `.github/boilerplate-sync-state.json`:
- `lastReportedSha` — the upstream SHA we last opened a PR/issue for. Prevents re-opening the same PR every run.
- `lastAppliedSha` — the upstream SHA where local files actually matched. Only advances after a sync run finds zero drift.

Drift is never silently hidden: if the open PR sits unmerged and upstream advances, a new PR opens for the new SHA.

---

## What The Agent Will Not Do

- It will not merge pull requests.
- It will not modify files outside the configured tracked lists.
- It will not blindly overwrite a customized `auto_overwrite` file — it always opens a PR for review.
- It will not modify `package.json` dependencies. Use Dependabot for that.
- It will not run without `GITHUB_TOKEN`.

---

## Running Locally

```bash
npm install
npm test
npm run lint
```

Dry run:

```bash
REPO_OWNER=your-org REPO_NAME=your-repo GITHUB_TOKEN=your-token DRY_RUN=true \
  node boilerplate-sync/index.js
```

---

## Project Structure

```text
boilerplate-sync/
├── index.js          # Orchestrator
├── upstream.js       # Fetch upstream file content
├── diff.js           # Compare local vs upstream
├── ai-summary.js     # GitHub Models integration
├── pr-body.js        # PR / issue body generation
└── github-api.js     # GitHub REST client

scripts/
├── install.js
└── templates/
    └── boilerplate-sync.yml

test/
├── diff.test.js
├── pr-body.test.js
└── upstream.test.js
```

---

## License

Apache 2.0. See [LICENSE](LICENSE).
