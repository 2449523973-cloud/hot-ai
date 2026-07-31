import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

export default function aiRouter() {
  const router = Router();
  router.post('/generate', authenticate, (req, res) => {
    const { prompt, model, type = 'text' } = req.body || {};
    res.json({
      status: 'ok',
      result: `[演示] AI ${type} 生成结果: ${(prompt || '').substring(0, 80)}...`,
      model: model || 'deepseek-v4-flash',
      usage: { total_tokens: 100 },
    });
  });
  return router;
}
