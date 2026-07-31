import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';

const heroImages = [
  { id: 'h1', url: 'https://picsum.photos/1200/400?1', title: 'AI社媒自动化', subtitle: '一键生成多平台内容', link: '/dashboard', order: 1 },
  { id: 'h2', url: 'https://picsum.photos/1200/400?2', title: '智能排版', subtitle: '自动适配各平台格式', link: '/contents', order: 2 },
  { id: 'h3', url: 'https://picsum.photos/1200/400?3', title: '数据驱动', subtitle: '实时追踪内容表现', link: '/dashboard', order: 3 },
];

export default function heroRouter() {
  const router = Router();
  router.get('/', (_req, res) => res.json({ images: heroImages }));
  router.post('/reorder', authenticate, (req, res) => {
    const { orders } = req.body || {};
    if (!Array.isArray(orders)) return res.status(400).json({ error: 'orders 必须是数组' });
    for (const img of heroImages) {
      const entry = orders.find(o => o.id === img.id);
      if (entry) img.order = entry.order;
    }
    res.json({ images: heroImages });
  });
  return router;
}
