import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

export default function publishRouter() {
  const router = Router();

  router.post('/', authenticate, (req, res) => {
    res.json({ status: 'ok', message: '发布任务已创建', publish_id: 'pub-' + Date.now() });
  });

  router.post('/all', authenticate, (req, res) => {
    res.json({ status: 'ok', message: '批量发布已完成', published: 3, failed: 0 });
  });

  router.get('/all', authenticate, (_req, res) => {
    res.json({ data: [], total: 0 });
  });

  return router;
}
