import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

export default function parseLinkRouter() {
  const router = Router();

  router.post('/', authenticate, (req, res) => {
    const { url } = req.body || {};
    if (!url) return res.status(400).json({ error: 'url 为必填项' });
    res.json({ status: 'ok', title: '解析结果示例', description: '链接描述', platform: 'xiaohongshu', images: [], video_url: null });
  });

  router.post('/download', authenticate, (req, res) => {
    res.json({ status: 'ok', url: 'https://picsum.photos/800/800', message: '下载完成（演示）' });
  });

  router.post('/remove-watermark', authenticate, (req, res) => {
    res.json({ status: 'ok', url: 'https://picsum.photos/800/800', message: '去水印完成（演示）' });
  });

  router.post('/save-to-library', authenticate, (req, res) => {
    res.json({ status: 'ok', id: 'saved-' + Date.now(), message: '已保存到素材库' });
  });

  return router;
}
