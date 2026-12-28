import express from 'express';
import {
  createReport,
  getLastRevertableReport,
  getReport,
  listReports,
  updateReport,
} from '../services/reportStore.js';
import { triggerQueueWorker } from '../services/queueWorker.js';
import { revertCommit } from '../services/gitService.js';

const router = express.Router();

const MAX_NOTE_LENGTH = 500;
const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;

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
