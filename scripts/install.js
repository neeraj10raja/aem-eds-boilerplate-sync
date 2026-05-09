#!/usr/bin/env node

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const args = {
    target: null,
    agentDir: 'boilerplate-sync',
    upstreamRepo: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--target') args.target = argv[++i];
    else if (arg === '--agent-dir') args.agentDir = argv[++i];
    else if (arg === '--upstream') args.upstreamRepo = argv[++i];
    else if (!args.target) args.target = arg;
  }

  return args;
}

function ensureInsideGitRepo(target) {
  if (!existsSync(join(target, '.git'))) {
    throw new Error(`Target does not look like a git repository: ${target}`);
  }
}

function rewriteWorkflow(workflow, agentDir) {
  return workflow
    .replaceAll('boilerplate-sync/*.js', `${agentDir}/*.js`)
    .replaceAll('node boilerplate-sync/index.js', `node ${agentDir}/index.js`);
}

function buildConfig(upstreamRepo) {
  const config = JSON.parse(readFileSync(join(repoRoot, 'boilerplate-sync.config.example.json'), 'utf8'));
  if (upstreamRepo) config.upstream_repo = upstreamRepo;
  return `${JSON.stringify(config, null, 2)}\n`;
}

function install(args) {
  if (!args.target) {
    throw new Error('Usage: node scripts/install.js --target /path/to/eds-repo [--upstream adobe/aem-boilerplate]');
  }

  const target = resolve(args.target);
  ensureInsideGitRepo(target);

  const agentTarget = join(target, args.agentDir);
  mkdirSync(agentTarget, { recursive: true });
  cpSync(join(repoRoot, 'boilerplate-sync'), agentTarget, { recursive: true });

  const workflowDir = join(target, '.github/workflows');
  mkdirSync(workflowDir, { recursive: true });
  const templatePath = join(repoRoot, 'scripts/templates/boilerplate-sync.yml');
  const workflow = readFileSync(templatePath, 'utf8');
  writeFileSync(join(workflowDir, 'boilerplate-sync.yml'), rewriteWorkflow(workflow, args.agentDir));

  const stateDir = join(target, '.github');
  mkdirSync(stateDir, { recursive: true });
  const statePath = join(stateDir, 'boilerplate-sync-state.json');
  if (!existsSync(statePath)) writeFileSync(statePath, `${JSON.stringify({ lastSyncedSha: null }, null, 2)}\n`);

  const configPath = join(target, 'boilerplate-sync.config.json');
  const configCreated = !existsSync(configPath);
  if (configCreated) writeFileSync(configPath, buildConfig(args.upstreamRepo));

  console.log(`Installed boilerplate-sync agent into ${target}`);
  if (!configCreated) console.log('Kept existing boilerplate-sync.config.json.');
  console.log('');
  console.log('Next steps in GitHub:');
  console.log('1. Enable Actions read/write workflow permissions.');
  console.log('2. Run "Boilerplate Sync" workflow manually once to seed state.');
  console.log('');
  console.log('Safe defaults: only scripts/aem.js auto-overwrites; everything else opens an issue.');
}

try {
  install(parseArgs(process.argv.slice(2)));
} catch (err) {
  console.error(`[install] ${err.message}`);
  process.exit(1);
}
