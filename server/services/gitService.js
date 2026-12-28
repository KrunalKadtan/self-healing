import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { REPO_ROOT } from './reportStore.js';

const execFileAsync = promisify(execFile);

async function runGit(args) {
  const { stdout, stderr } = await execFileAsync('git', args, {
    cwd: REPO_ROOT,
    maxBuffer: 5 * 1024 * 1024,
  });
  return { stdout: stdout.replace(/[\r\n]+$/, ''), stderr: stderr.trim() };
}

export async function getChangedFiles() {
  const { stdout } = await runGit(['status', '--porcelain']);
  if (!stdout) return [];
  return stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const status = line.slice(0, 2).trim();
      const filePath = line.slice(3).trim().replace(/\\/g, '/');
      return { status, path: filePath };
    });
}

export async function getDiffStats() {
  const { stdout } = await runGit(['diff', '--numstat', 'client/src']);
  if (!stdout) return { files: 0, linesChanged: 0 };
  let files = 0;
  let linesChanged = 0;
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [added, deleted] = line.split('\t');
    files += 1;
    linesChanged += (Number(added) || 0) + (Number(deleted) || 0);
  }
  return { files, linesChanged };
}

export async function getClientSrcDiff() {
  const { stdout } = await runGit(['diff', 'client/src']);
  return stdout;
}

export async function rollbackClient() {
  await runGit(['checkout', '--', 'client/']);
  await runGit(['clean', '-fd', 'client/']);
}

export async function commitFix(reportId, summary) {
  const safeSummary = String(summary || 'auto-fix')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 60);
  await runGit(['add', 'client/src']);
  await runGit(['commit', '-m', `fix(${reportId}): ${safeSummary}`]);
  const { stdout: hash } = await runGit(['rev-parse', 'HEAD']);
  return hash.trim();
}

export async function revertCommit(commitHash) {
  const { stdout: subject } = await runGit([
    'log',
    '-1',
    '--pretty=%s',
    commitHash,
  ]);
  if (!subject.trim().startsWith('fix(rep_')) {
    throw new Error('Refusing to revert a non-agent commit.');
  }
  try {
    await runGit(['revert', '--no-edit', commitHash]);
  } catch (err) {
    try {
      await runGit(['revert', '--abort']);
    } catch {
      // Ignore if no revert is in progress
    }
    throw new Error(
      'Cannot undo this fix automatically because a newer commit modified the same lines.'
    );
  }
  const { stdout: revertHash } = await runGit(['rev-parse', 'HEAD']);
  return revertHash.trim();
}
