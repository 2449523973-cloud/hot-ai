import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';

const tasks = new Map();

export default function tasksRouter() {
  const router = Router();

  router.get('/', authenticate, (req, res) => {
    const { active_only } = req.query;
    let list = [...tasks.values()];
    if (active_only !== 'false') list = list.filter(t => t.active);
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json({ data: list, total: list.length });
  });

  router.post('/', authenticate, (req, res) => {
    const t = {
      id: uuidv4(), active: true, schedule: '0 9 * * *', content_type: 'image',
      platform: 'xiaohongshu', account_ids: [], ...req.body,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    tasks.set(t.id, t);
    res.status(201).json(t);
  });

  router.put('/:id', authenticate, (req, res) => {
    const t = tasks.get(req.params.id);
    if (!t) return res.status(404).json({ error: '任务不存在' });
    Object.assign(t, req.body, { updated_at: new Date().toISOString() });
    res.json(t);
  });

  router.delete('/:id', authenticate, (req, res) => {
    if (!tasks.has(req.params.id)) return res.status(404).json({ error: '任务不存在' });
    tasks.delete(req.params.id);
    res.json({ message: '删除成功' });
  });

  router.post('/recompute-next-run', authenticate, (req, res) => {
    for (const t of tasks.values()) {
      t.next_run = new Date(Date.now() + 3600000).toISOString();
    }
    res.json({ message: '已重新计算', tasks: [...tasks.values()] });
  });

  return router;
}
