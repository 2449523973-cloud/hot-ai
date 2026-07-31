import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';

export default function dashboardRouter() {
  const router = Router();
  router.get('/', optionalAuth, (_req, res) => {
    res.json({
      total_contents: 42,
      published_count: 18,
      scheduled_count: 7,
      draft_count: 17,
      total_views: 125000,
      total_likes: 8900,
      accounts: [
        { platform: 'weibo', name: 'HOT AI 官方微博', followers: 12000 },
        { platform: 'xiaohongshu', name: 'HOT AI 小红书', followers: 8500 },
        { platform: 'douyin', name: 'HOT AI 抖音', followers: 25000 },
      ],
      recent_publishes: [
        { id: '1', title: 'AI自动生成爆款标题的5个技巧', platform: 'xiaohongshu', published_at: new Date().toISOString(), views: 3200 },
        { id: '2', title: '用AI做社媒运营，效率提升10倍', platform: 'douyin', published_at: new Date(Date.now() - 86400000).toISOString(), views: 8900 },
      ],
      upcoming_scheduled: [
        { id: '3', title: '7月社媒运营复盘', platform: 'weibo', scheduled_at: new Date(Date.now() + 86400000).toISOString() },
      ],
    });
  });
  return router;
}
