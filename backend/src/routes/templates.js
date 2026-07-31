import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';

const templates = new Map();

export default function templatesRouter() {
  const router = Router();

  router.get('/', authenticate, (req, res) => {
    const list = [...templates.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json({ data: list, total: list.length });
  });

  router.post('/', authenticate, (req, res) => {
    const t = { id: uuidv4(), name: '新模板', platform: 'xiaohongshu', category: '图文', ...req.body, created_at: new Date().toISOString() };
    templates.set(t.id, t);
    res.status(201).json(t);
  });

  router.post('/from-content', authenticate, (req, res) => {
    const { content_id, name } = req.body || {};
    const t = { id: uuidv4(), name: name || '从内容创建', source_content_id: content_id, platform: 'xiaohongshu', created_at: new Date().toISOString() };
    templates.set(t.id, t);
    res.status(201).json(t);
  });

  router.put('/:id', authenticate, (req, res) => {
    const t = templates.get(req.params.id);
    if (!t) return res.status(404).json({ error: '模板不存在' });
    Object.assign(t, req.body);
    res.json(t);
  });

  router.delete('/:id', authenticate, (req, res) => {
    if (!templates.has(req.params.id)) return res.status(404).json({ error: '模板不存在' });
    templates.delete(req.params.id);
    res.json({ message: '删除成功' });
  });

  return router;
}
