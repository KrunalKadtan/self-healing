import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import reportsRouter from './routes/reports.js';
import { initStore, REPO_ROOT } from './services/reportStore.js';
import { triggerQueueWorker } from './services/queueWorker.js';

function loadRootEnv() {
  const envPath = path.join(REPO_ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadRootEnv();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/reports', reportsRouter);

await initStore();
triggerQueueWorker();

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
