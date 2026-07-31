import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

export default function editRouter() {
  const router = Router();

  router.post('/image', authenticate, (req, res) => {
    res.json({ status: 'ok', url: 'https://picsum.photos/800/800?random=' + Date.now(), message: '图片编辑完成（演示）' });
  });

  router.post('/image-animate', authenticate, (req, res) => {
    res.json({ status: 'ok', url: null, message: '图片动画生成完成（演示）' });
  });

  router.post('/images-to-gif', authenticate, (req, res) => {
    res.json({ status: 'ok', url: null, message: 'GIF 生成完成（演示）' });
  });

  router.post('/video', authenticate, (req, res) => {
    res.json({ status: 'ok', url: null, message: '视频编辑完成（演示）' });
  });

  router.post('/video-concat', authenticate, (req, res) => {
    res.json({ status: 'ok', url: null, message: '视频拼接完成（演示）' });
  });

  router.post('/storyboard-film', authenticate, (req, res) => {
    res.json({ status: 'ok', url: null, message: '故事板影片生成完成（演示）' });
  });

  return router;
}
