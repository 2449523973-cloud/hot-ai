import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';

const items = [
  { id: '1', title: 'AI自动生成爆款标题的5个技巧', platform: 'xiaohongshu', tags: ['AI', '运营'], views: 32000, likes: 2100, published_at: new Date().toISOString() },
  { id: '2', title: '用AI做社媒运营效率提升10倍', platform: 'douyin', tags: ['AI', '效率'], views: 15000, likes: 980, published_at: new Date(Date.now() - 86400000).toISOString() },
  { id: '3', title: '2026年社媒趋势报告', platform: 'weibo', tags: ['趋势', '报告'], views: 28000, likes: 1500, published_at: new Date(Date.now() - 172800000).toISOString() },
  { id: '4', title: '新手如何用AI做短视频', platform: 'douyin', tags: ['AI', '新手', '短视频'], views: 45000, likes: 3200, published_at: new Date(Date.now() - 259200000).toISOString() },
  { id: '5', title: '小红书AI作图全攻略', platform: 'xiaohongshu', tags: ['AI', '设计'], views: 12000, likes: 870, published_at: new Date(Date.now() - 345600000).toISOString() },
];

export default function trendingRouter() {
  const router = Router();
  router.get('/', optionalAuth, (_req, res) => res.json(items));
  return router;
}
