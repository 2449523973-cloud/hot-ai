import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

export default function websiteRouter() {
  const router = Router();
  router.post('/test', authenticate, (req, res) => {
    const { url } = req.body || {};
    res.json({ status: 'ok', url, reachable: true, status_code: 200, message: '网站可达（演示）' });
  });
  return router;
}
