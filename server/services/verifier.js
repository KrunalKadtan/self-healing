import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { CLIENT_ROOT, REPO_ROOT } from './reportStore.js';
import { getChangedFiles, getClientSrcDiff, getDiffStats } from './gitService.js';

const execFileAsync = promisify(execFile);

const PROTECTED_PATHS = new Set([
  'client/package.json',
  'client/package-lock.json',
  'client/index.html',
  'client/vite.config.js',
  'client/src/components/BugReportModal.jsx',
  'client/src/components/ReportStatusBar.jsx',
  'client/src/utils/screenshot.js',
  'client/src/utils/budget.test.js',
]);

const BANNED_DIFF_PATTERNS = [
  /dangerouslySetInnerHTML/,
  /\beval\s*\(/,
  /new\s+Function\s*\(/,
  /document\.cookie/,
  /fetch\s*\(\s*['"`]https?:\/\//i,
];

const MAX_CHANGED_FILES = 4;
const MAX_CHANGED_LINES = 150;

export async function verifyChanges(agentResult, preExistingOutsidePaths = new Set()) {
  const allChanged = await getChangedFiles();
  const changed = allChanged.filter(
    (item) => item.path.startsWith('client/') || !preExistingOutsidePaths.has(item.path)
  );

  if (changed.length === 0) {
    return {
      ok: false,
      reason:
        agentResult?.explanation ||
        'No files were modified. Please clarify what needs to be fixed.',
    };
  }

  for (const item of changed) {
    if (!item.path.startsWith('client/src/')) {
      return {
        ok: false,
        reason: `Blocked edit outside client/src/: ${item.path}`,
      };
    }
    if (PROTECTED_PATHS.has(item.path)) {
      return {
        ok: false,
        reason: `Blocked edit to protected file: ${item.path}`,
      };
    }
  }

  const stats = await getDiffStats();
  if (stats.files > MAX_CHANGED_FILES || stats.linesChanged > MAX_CHANGED_LINES) {
    return {
      ok: false,
      reason: `Patch exceeded diff budget (${stats.files} files, ${stats.linesChanged} lines).`,
    };
  }

  const diffText = await getClientSrcDiff();
  for (const pattern of BANNED_DIFF_PATTERNS) {
    if (pattern.test(diffText)) {
      return {
        ok: false,
        reason: `Patch rejected by security diff check (${pattern.source}).`,
      };
    }
  }

  try {
    await execFileAsync('npm', ['run', 'build'], {
      cwd: CLIENT_ROOT,
      shell: process.platform === 'win32',
      timeout: 30_000,
    });
  } catch (err) {
    return {
      ok: false,
      reason: `Client build failed: ${(err.stderr || err.message).slice(0, 200)}`,
    };
  }

  try {
    await execFileAsync('node', ['--test', 'client/src/utils/budget.test.js'], {
      cwd: REPO_ROOT,
      timeout: 15_000,
    });
  } catch (err) {
    return {
      ok: false,
      reason: `Unit tests failed: ${(err.stdout || err.message).slice(0, 200)}`,
    };
  }

  return {
    ok: true,
    changedFiles: changed.map((c) => c.path),
  };
}
