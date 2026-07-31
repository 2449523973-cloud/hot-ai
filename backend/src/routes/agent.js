import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

export default function agentRouter() {
  const router = Router();
  router.use(authenticate);

  router.get('/status', (_req, res) => {
    res.json({ online: true, queue_size: 0, workers: 2 });
  });

  router.get('/jobs', (req, res) => {
    res.json({ data: [], total: 0, limit: parseInt(req.query.limit) || 10 });
  });

  router.get('/download', (_req, res) => {
    res.json({ status: 'ok', message: 'Agent 下载链接（演示）' });
  });

  return router;
}
