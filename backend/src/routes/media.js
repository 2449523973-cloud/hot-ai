import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
const mediaItems = new Map();

export default function mediaRouter() {
  const router = Router();

  router.get('/', authenticate, (req, res) => {
    const { limit = 200, type, is_featured } = req.query;
    let list = [...mediaItems.values()];
    if (type) list = list.filter(m => m.type === type);
    if (is_featured === 'true') list = list.filter(m => m.is_featured);
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json({ data: list.slice(0, Number(limit)), total: list.length });
  });

  router.post('/', authenticate, upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: '请上传文件' });
    const m = {
      id: uuidv4(),
      filename: req.file.originalname,
      type: req.file.mimetype.startsWith('image/') ? 'image' : req.file.mimetype.startsWith('video/') ? 'video' : 'other',
      size: req.file.size,
      url: `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`,
      is_featured: false,
      created_at: new Date().toISOString(),
    };
    mediaItems.set(m.id, m);
    res.status(201).json(m);
  });

  router.post('/save-url', authenticate, (req, res) => {
    const { url } = req.body || {};
    if (!url) return res.status(400).json({ error: 'url 为必填项' });
    const m = { id: uuidv4(), filename: url.split('/').pop() || 'untitled', type: 'image', size: 0, url, is_featured: false, created_at: new Date().toISOString() };
    mediaItems.set(m.id, m);
    res.status(201).json(m);
  });

  router.put('/:id', authenticate, (req, res) => {
    const m = mediaItems.get(req.params.id);
    if (!m) return res.status(404).json({ error: '素材不存在' });
    Object.assign(m, req.body);
    res.json(m);
  });

  router.delete('/:id', authenticate, (req, res) => {
    if (!mediaItems.has(req.params.id)) return res.status(404).json({ error: '素材不存在' });
    mediaItems.delete(req.params.id);
    res.json({ message: '删除成功' });
  });

  return router;
}
