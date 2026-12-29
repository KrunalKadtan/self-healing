import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..');
export const CLIENT_ROOT = path.join(REPO_ROOT, 'client');
export const DATA_DIR = path.join(SERVER_ROOT, 'data');
export const REPORTS_DIR = path.join(DATA_DIR, 'reports');
export const SCREENSHOTS_DIR = path.join(DATA_DIR, 'screenshots');
const QUEUE_FILE = path.join(DATA_DIR, 'queue.json');
const USAGE_FILE = path.join(DATA_DIR, 'usage.json');

async function ensureDirs() {
  await fs.mkdir(REPORTS_DIR, { recursive: true });
  await fs.mkdir(SCREENSHOTS_DIR, { recursive: true });
}

async function atomicWriteJson(filePath, data) {
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

async function readQueue() {
  try {
    const raw = await fs.readFile(QUEUE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeQueue(queue) {
  await ensureDirs();
  await atomicWriteJson(QUEUE_FILE, queue);
}

export async function initStore() {
  await ensureDirs();
  const reports = await listReports();
  const queue = await readQueue();
  const queuedSet = new Set(queue);
  let queueChanged = false;

  for (const report of reports) {
    if (report.status === 'working' || report.status === 'verifying') {
      await updateReport(report.id, {
        status: 'not_fixed',
        explanation: 'Server restarted before this report finished.',
      });
    }
  }

  // Re-enqueue any orphaned 'waiting' reports (oldest first) missing from queue.json
  const waitingOldestFirst = [...reports]
    .reverse()
    .filter((r) => r.status === 'waiting' && !queuedSet.has(r.id));

  for (const report of waitingOldestFirst) {
    queue.push(report.id);
    queuedSet.add(report.id);
    queueChanged = true;
  }

  if (queueChanged) {
    await writeQueue(queue);
  }
}

export async function createReport({ note, screenshotBuffer }) {
  await ensureDirs();
  const id = `rep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const screenshotPath = path.join(SCREENSHOTS_DIR, `${id}.png`);
  await fs.writeFile(screenshotPath, screenshotBuffer);

  const report = {
    id,
    note,
    screenshotFile: `${id}.png`,
    status: 'waiting',
    explanation: 'Queued and waiting for the healing agent.',
    commitHash: null,
    reverted: false,
    changedFiles: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await atomicWriteJson(path.join(REPORTS_DIR, `${id}.json`), report);
  const queue = await readQueue();
  queue.push(id);
  await writeQueue(queue);
  return report;
}

export async function getReport(id) {
  try {
    const raw = await fs.readFile(path.join(REPORTS_DIR, `${id}.json`), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function updateReport(id, patch) {
  const existing = await getReport(id);
  if (!existing) return null;
  const updated = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await atomicWriteJson(path.join(REPORTS_DIR, `${id}.json`), updated);
  return updated;
}

export async function listReports() {
  await ensureDirs();
  const files = await fs.readdir(REPORTS_DIR);
  const reports = [];
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    try {
      const raw = await fs.readFile(path.join(REPORTS_DIR, file), 'utf8');
      reports.push(JSON.parse(raw));
    } catch {
      // Skip malformed report files
    }
  }
  return reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function dequeueReportId() {
  const queue = await readQueue();
  if (queue.length === 0) return null;
  const [nextId, ...rest] = queue;
  await writeQueue(rest);
  return nextId;
}

export async function getLastRevertableReport() {
  const reports = await listReports();
  return reports.find(
    (r) => r.status === 'fixed' && r.commitHash && !r.reverted
  ) || null;
}

export async function getQueueLength() {
  const queue = await readQueue();
  return queue.length;
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

export async function getDailyUsage() {
  const today = getTodayKey();
  try {
    const raw = await fs.readFile(USAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed?.date === today) {
      return {
        date: today,
        runs: Number(parsed.runs) || 0,
        totalTokens: Number(parsed.totalTokens) || 0,
      };
    }
  } catch {
    // Missing or unreadable usage file starts fresh for today
  }
  return { date: today, runs: 0, totalTokens: 0 };
}

export async function recordDailyUsage(usage) {
  await ensureDirs();
  const current = await getDailyUsage();
  const updated = {
    date: current.date,
    runs: current.runs + 1,
    totalTokens: current.totalTokens + (Number(usage?.total_tokens) || 0),
  };
  await atomicWriteJson(USAGE_FILE, updated);
  return updated;
}
