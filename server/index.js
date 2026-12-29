import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import reportsRouter from './routes/reports.js';
import { initStore, REPO_ROOT } from './services/reportStore.js';
import { triggerQueueWorker } from './services/queueWorker.js';

dotenv.config({ path: path.join(REPO_ROOT, '.env') });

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
