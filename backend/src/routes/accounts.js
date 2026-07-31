import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';

const accounts = new Map();

export default function accountsRouter() {
  const router = Router();

  router.get('/', authenticate, (req, res) => {
    res.json({ data: [...accounts.values()], total: accounts.size });
  });

  router.post('/', authenticate, (req, res) => {
    const a = { id: uuidv4(), platform: 'xiaohongshu', name: '新账号', cookies: '', ...req.body, created_at: new Date().toISOString() };
    accounts.set(a.id, a);
    res.status(201).json(a);
  });

  router.get('/:id', authenticate, (req, res) => {
    const a = accounts.get(req.params.id);
    if (!a) return res.status(404).json({ error: '账号不存在' });
    res.json(a);
  });

  router.put('/:id', authenticate, (req, res) => {
    const a = accounts.get(req.params.id);
    if (!a) return res.status(404).json({ error: '账号不存在' });
    Object.assign(a, req.body);
    res.json(a);
  });

  router.delete('/:id', authenticate, (req, res) => {
    if (!accounts.has(req.params.id)) return res.status(404).json({ error: '账号不存在' });
    accounts.delete(req.params.id);
    res.json({ message: '删除成功' });
  });

  return router;
}
