import {
  existsSync, readFileSync, writeFileSync, mkdirSync,
} from 'fs';
import { dirname } from 'path';
import { pathToFileURL } from 'url';
import {
  getDefaultBranchSha,
  getFileContent,
  createBranch,
  upsertFile,
  checkOpenPRs,
  checkOpenIssues,
  createPR,
  createIssue,
} from './github-api.js';
import {
  getLatestCommitSha,
  getCommitsBetween,
  getUpstreamFile,
} from './upstream.js';
import { classifyFile } from './diff.js';
import { summarizeChange } from './ai-summary.js';
import { buildPRBody, buildIssueBody } from './pr-body.js';
import { validatePathList } from './paths.js';

const CONFIG_PATH = 'boilerplate-sync.config.json';
const STATE_PATH = '.github/boilerplate-sync-state.json';
const PR_LABEL = 'boilerplate-sync';
const ISSUE_LABEL = 'boilerplate-drift';

const DEFAULT_CONFIG = {
  upstream_repo: 'adobe/aem-boilerplate',
  upstream_branch: 'main',
  auto_overwrite_files: ['scripts/aem.js'],
  tracked_files: [],
  ai_summary_enabled: true,
  model: 'gpt-4o',
  default_branch: 'main',
};

function loadConfig() {
  if (!existsSync(CONFIG_PATH)) {
    throw new Error(`Missing ${CONFIG_PATH}. Run scripts/install.js or copy boilerplate-sync.config.example.json.`);
  }
  const merged = { ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) };
  merged.auto_overwrite_files = validatePathList(merged.auto_overwrite_files, 'auto_overwrite_files');
  merged.tracked_files = validatePathList(merged.tracked_files, 'tracked_files');
  return merged;
}

function loadState() {
  const empty = { lastReportedSha: null, lastAppliedSha: null };
  if (!existsSync(STATE_PATH)) return empty;
  try {
    const data = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
    return {
      lastReportedSha: data.lastReportedSha ?? data.lastSyncedSha ?? null,
      lastAppliedSha: data.lastAppliedSha ?? null,
    };
  } catch {
    return empty;
  }
}

function saveState(state) {
  mkdirSync(dirname(STATE_PATH), { recursive: true });
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

function buildContext() {
  const owner = process.env.REPO_OWNER;
  const repo = process.env.REPO_NAME;
  const token = process.env.GITHUB_TOKEN;
  const dryRun = process.env.DRY_RUN === 'true';

  if (!owner || !repo || !token) {
    throw new Error('REPO_OWNER, REPO_NAME, and GITHUB_TOKEN env vars are required');
  }
  return {
    owner, repo, token, dryRun,
  };
}

function dnsSafeBranchName(upstreamSha) {
  const date = new Date().toISOString().slice(0, 10);
  return `boilerplate-sync-${date}-${upstreamSha.slice(0, 7)}`;
}

function prTitleFor(upstreamRepo, upstreamSha) {
  return `chore: sync boilerplate from ${upstreamRepo} @ ${upstreamSha.slice(0, 7)}`;
}

function issueTitleFor(upstreamSha) {
  return `Boilerplate drift detected @ ${upstreamSha.slice(0, 7)}`;
}

async function compareFiles({
  files, mode, upstreamOwner, upstreamRepo, upstreamBranch, token,
}) {
  const drifted = [];

  for (const path of files) {
    const upstreamContent = await getUpstreamFile(upstreamOwner, upstreamRepo, upstreamBranch, path, token);
    const localContent = existsSync(path) ? readFileSync(path, 'utf8') : null;

    const status = classifyFile({ localContent, upstreamContent }, mode);
    if (status === 'in-sync') {
      console.log(`[sync] in-sync: ${path}`);
      continue;
    }
    if (status === 'upstream-missing') {
      console.log(`[sync] upstream-missing: ${path} (skipping)`);
      continue;
    }
    if (status === 'local-missing') {
      console.log(`[sync] local-missing: ${path} (skipping — not part of fork)`);
      continue;
    }

    console.log(`[sync] drift (${mode}): ${path}`);
    drifted.push({
      path, mode, localContent, upstreamContent, status,
    });
  }

  return drifted;
}

async function annotateWithSummaries(driftedFiles, commits, config, token) {
  if (!config.ai_summary_enabled) {
    driftedFiles.forEach((f) => { f.summary = null; });
    return;
  }

  for (const file of driftedFiles) {
    try {
      file.summary = await summarizeChange({
        filePath: file.path,
        localContent: file.localContent,
        upstreamContent: file.upstreamContent,
        commits,
        token,
        model: config.model,
      });
      console.log(`[ai-summary] ${file.path}: ${file.summary?.category}`);
    } catch (err) {
      console.error(`[ai-summary] Failed for ${file.path}: ${err.message}`);
      file.summary = null;
    }
  }
}

async function openOverwritePR({
  files, upstreamSha, lastAppliedSha, commitsBetween, config, context,
}) {
  const {
    owner, repo, token, dryRun,
  } = context;
  const title = prTitleFor(config.upstream_repo, upstreamSha);

  if (await checkOpenPRs(owner, repo, { titlePrefix: title }, token)) {
    console.log(`[sync] Open PR for ${upstreamSha.slice(0, 7)} already exists. Skipping.`);
    return false;
  }

  const branch = dnsSafeBranchName(upstreamSha);
  const body = buildPRBody({
    files,
    upstreamRepo: config.upstream_repo,
    upstreamSha,
    lastSyncedSha: lastAppliedSha,
    commitsBetween,
  });

  if (dryRun) {
    console.log(`[DRY RUN] Would open PR "${title}" with ${files.length} file(s)`);
    return true;
  }

  const baseSha = await getDefaultBranchSha(owner, repo, token, config.default_branch);
  await createBranch(owner, repo, branch, baseSha, token);

  for (const file of files) {
    const existing = await getFileContent(owner, repo, file.path, branch, token);
    await upsertFile(
      owner,
      repo,
      branch,
      file.path,
      file.upstreamContent,
      `chore: sync ${file.path} from ${config.upstream_repo}@${upstreamSha.slice(0, 7)}`,
      existing?.sha,
      token,
    );
  }

  const pr = await createPR(owner, repo, {
    title,
    body,
    head: branch,
    base: config.default_branch,
    labels: [PR_LABEL],
  }, token);
  console.log(`[sync] PR created: ${pr.url}`);
  return true;
}

async function openDriftIssue({
  files, upstreamSha, lastAppliedSha, commitsBetween, config, context,
}) {
  const { owner, repo, token, dryRun } = context;
  const title = issueTitleFor(upstreamSha);

  if (await checkOpenIssues(owner, repo, { label: ISSUE_LABEL, title }, token)) {
    console.log(`[sync] Open drift issue for ${upstreamSha.slice(0, 7)} already exists. Skipping.`);
    return false;
  }

  const body = buildIssueBody({
    files,
    upstreamRepo: config.upstream_repo,
    upstreamSha,
    lastSyncedSha: lastAppliedSha,
    commitsBetween,
  });

  if (dryRun) {
    console.log(`[DRY RUN] Would open issue "${title}" with ${files.length} file(s)`);
    return true;
  }

  const issue = await createIssue(owner, repo, {
    title,
    body,
    labels: [ISSUE_LABEL],
  }, token);
  console.log(`[sync] Issue created: ${issue.url}`);
  return true;
}

async function main() {
  const config = loadConfig();
  const context = buildContext();
  const state = loadState();

  const [upstreamOwner, upstreamRepo] = config.upstream_repo.split('/');
  const upstreamSha = await getLatestCommitSha(
    upstreamOwner,
    upstreamRepo,
    config.upstream_branch,
    context.token,
  );
  console.log(`[sync] upstream=${config.upstream_repo}@${upstreamSha.slice(0, 7)} reported=${state.lastReportedSha?.slice(0, 7) ?? 'never'} applied=${state.lastAppliedSha?.slice(0, 7) ?? 'never'}`);

  const overwriteDrift = await compareFiles({
    files: config.auto_overwrite_files,
    mode: 'overwrite',
    upstreamOwner,
    upstreamRepo,
    upstreamBranch: config.upstream_branch,
    token: context.token,
  });

  const reviewDrift = await compareFiles({
    files: config.tracked_files,
    mode: 'review',
    upstreamOwner,
    upstreamRepo,
    upstreamBranch: config.upstream_branch,
    token: context.token,
  });

  if (overwriteDrift.length === 0 && reviewDrift.length === 0) {
    console.log('[sync] All tracked files match upstream.');
    if (!context.dryRun) {
      saveState({ lastReportedSha: upstreamSha, lastAppliedSha: upstreamSha });
    }
    return;
  }

  const overwriteNeedsReport = overwriteDrift.length > 0
    && !(await checkOpenPRs(
      context.owner,
      context.repo,
      { titlePrefix: prTitleFor(config.upstream_repo, upstreamSha) },
      context.token,
    ));
  const reviewNeedsReport = reviewDrift.length > 0
    && !(await checkOpenIssues(
      context.owner,
      context.repo,
      { label: ISSUE_LABEL, title: issueTitleFor(upstreamSha) },
      context.token,
    ));

  if (!overwriteNeedsReport && !reviewNeedsReport) {
    console.log(`[sync] Drift for ${upstreamSha.slice(0, 7)} already has open PR/issue. Awaiting human review.`);
    if (!context.dryRun) {
      saveState({ lastReportedSha: upstreamSha, lastAppliedSha: state.lastAppliedSha });
    }
    return;
  }

  const commitsBetween = await getCommitsBetween(
    upstreamOwner,
    upstreamRepo,
    state.lastAppliedSha,
    upstreamSha,
    context.token,
  );

  const filesToSummarize = [
    ...(overwriteNeedsReport ? overwriteDrift : []),
    ...(reviewNeedsReport ? reviewDrift : []),
  ];
  await annotateWithSummaries(filesToSummarize, commitsBetween, config, context.token);

  let reportedAny = false;

  if (overwriteNeedsReport) {
    const opened = await openOverwritePR({
      files: overwriteDrift,
      upstreamSha,
      lastAppliedSha: state.lastAppliedSha,
      commitsBetween,
      config,
      context,
    });
    reportedAny = reportedAny || opened;
  }

  if (reviewNeedsReport) {
    const opened = await openDriftIssue({
      files: reviewDrift,
      upstreamSha,
      lastAppliedSha: state.lastAppliedSha,
      commitsBetween,
      config,
      context,
    });
    reportedAny = reportedAny || opened;
  }

  if (reportedAny && !context.dryRun) {
    saveState({ lastReportedSha: upstreamSha, lastAppliedSha: state.lastAppliedSha });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`[sync] Fatal: ${err.message}`);
    process.exit(1);
  });
}

export {
  DEFAULT_CONFIG,
  buildContext,
  dnsSafeBranchName,
  issueTitleFor,
  loadConfig,
  loadState,
  main,
  prTitleFor,
  saveState,
};
