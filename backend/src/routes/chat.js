import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

export default function chatRouter() {
  const router = Router();
  router.post('/', authenticate, (req, res) => {
    const { message, model } = req.body || {};
    res.json({
      status: 'ok',
      reply: `[演示] AI 回复: "${(message || '你好').substring(0, 50)}" → 这是一个演示响应。`,
      model: model || 'deepseek-v4-flash',
    });
  });
  return router;
}
