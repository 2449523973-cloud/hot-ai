import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';

// ponytail: Map 存储，换数据库时替换
const contents = new Map();

export function seedContents() {
  const sample = { id: uuidv4(), title: 'AI写作示例', body: '这是一篇AI生成的内容示例', platform: 'xiaohongshu', status: 'published', featured: false, views: 0, likes: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  contents.set(sample.id, sample);
}

function sanitize(c) {
  const { ...rest } = c;
  return rest;
}

export default function contentsRouter() {
  const router = Router();

  router.get('/', authenticate, (req, res) => {
    const { status, platform, page = 1, limit = 20 } = req.query;
    let list = [...contents.values()];
    if (status) list = list.filter(c => c.status === status);
    if (platform) list = list.filter(c => c.platform === platform);
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const start = (Number(page) - 1) * Number(limit);
    res.json({ data: list.slice(start, start + Number(limit)).map(sanitize), total: list.length, page: Number(page), limit: Number(limit) });
  });

  router.post('/', authenticate, (req, res) => {
    const { title, body, platform, status = 'draft' } = req.body || {};
    if (!title) return res.status(400).json({ error: '标题为必填项' });
    const c = { id: uuidv4(), title, body: body || '', platform: platform || 'weibo', status, featured: false, views: 0, likes: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    contents.set(c.id, c);
    res.status(201).json(sanitize(c));
  });

  router.get('/:id', authenticate, (req, res) => {
    const c = contents.get(req.params.id);
    if (!c) return res.status(404).json({ error: '内容不存在' });
    res.json(sanitize(c));
  });

  router.put('/:id', authenticate, (req, res) => {
    const c = contents.get(req.params.id);
    if (!c) return res.status(404).json({ error: '内容不存在' });
    Object.assign(c, req.body, { updated_at: new Date().toISOString() });
    res.json(sanitize(c));
  });

  router.delete('/:id', authenticate, (req, res) => {
    if (!contents.has(req.params.id)) return res.status(404).json({ error: '内容不存在' });
    contents.delete(req.params.id);
    res.json({ message: '删除成功' });
  });

  router.post('/:id/toggle-featured', authenticate, (req, res) => {
    const c = contents.get(req.params.id);
    if (!c) return res.status(404).json({ error: '内容不存在' });
    c.featured = !c.featured;
    res.json(sanitize(c));
  });

  return router;
}
