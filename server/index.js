import express from 'express';
import reportsRouter from './routes/reports.js';
import { initStore } from './services/reportStore.js';
import { triggerQueueWorker } from './services/queueWorker.js';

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
