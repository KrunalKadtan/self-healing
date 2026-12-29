import express from 'express';
import {
  createReport,
  getDailyUsage,
  getLastRevertableReport,
  getQueueLength,
  getReport,
  listReports,
  updateReport,
} from '../services/reportStore.js';
import { triggerQueueWorker } from '../services/queueWorker.js';
import { revertCommit } from '../services/gitService.js';

const router = express.Router();

const MAX_NOTE_LENGTH = 500;
const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const RATE_WINDOW_MS = 30 * 60 * 1000;
const MAX_REPORTS_PER_WINDOW = Number(process.env.MAX_REPORTS_PER_WINDOW) || 5;
const MAX_QUEUE_DEPTH = Number(process.env.MAX_QUEUE_DEPTH) || 5;
const MAX_DAILY_RUNS = Number(process.env.MAX_DAILY_RUNS) || 12;
const MAX_DAILY_TOKENS = Number(process.env.MAX_DAILY_TOKENS) || 500_000;

const submissionTimestamps = new Map();

function checkRateLimit(clientKey) {
  const now = Date.now();
  const recent = (submissionTimestamps.get(clientKey) || []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );
  if (recent.length >= MAX_REPORTS_PER_WINDOW) {
    submissionTimestamps.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  submissionTimestamps.set(clientKey, recent);
  return true;
}

function sanitizeNote(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, MAX_NOTE_LENGTH);
}

function parseScreenshotDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const buffer = Buffer.from(match[1], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_SCREENSHOT_BYTES) {
    return null;
  }
  return buffer;
}

router.post('/', async (req, res) => {
  try {
    const queueLength = await getQueueLength();
    if (queueLength >= MAX_QUEUE_DEPTH) {
      return res.status(429).json({
        error: `Report queue is full (max ${MAX_QUEUE_DEPTH} pending). Please wait for current reports to finish.`,
      });
    }

    const usage = await getDailyUsage();
    if (usage.runs >= MAX_DAILY_RUNS || usage.totalTokens >= MAX_DAILY_TOKENS) {
      return res.status(429).json({
        error: 'Daily agent quota limit reached. Please try again tomorrow.',
      });
    }

    const clientKey = req.ip || 'local';
    if (!checkRateLimit(clientKey)) {
      return res.status(429).json({
        error: `Rate limit exceeded (max ${MAX_REPORTS_PER_WINDOW} reports per 30 minutes).`,
      });
    }

    const note = sanitizeNote(req.body?.note);
    if (!note) {
      return res.status(400).json({ error: 'Bug note is required.' });
    }

    const screenshotBuffer = parseScreenshotDataUrl(req.body?.screenshot);
    if (!screenshotBuffer) {
      return res.status(400).json({ error: 'Valid PNG screenshot is required.' });
    }

    const report = await createReport({ note, screenshotBuffer });
    triggerQueueWorker();
    return res.status(201).json({ report });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create report.' });
  }
});

router.get('/', async (_req, res) => {
  try {
    const reports = await listReports();
    return res.json({ reports });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to list reports.' });
  }
});

router.post('/undo-last', async (_req, res) => {
  try {
    const lastReport = await getLastRevertableReport();
    if (!lastReport) {
      return res.status(404).json({ error: 'No committed fix available to undo.' });
    }

    const revertHash = await revertCommit(lastReport.commitHash);
    const updated = await updateReport(lastReport.id, {
      reverted: true,
      revertCommitHash: revertHash,
      explanation: `${lastReport.explanation} (Reverted by user)`,
    });

    return res.json({ ok: true, report: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to undo last fix.' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const report = await getReport(req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }
    return res.json({ report });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to read report.' });
  }
});

export default router;
