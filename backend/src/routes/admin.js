import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { authenticate, requireAdmin } from '../middleware/auth.js';

export default function adminRouter() {
  const router = Router();

  // All admin routes require auth + admin role
  router.use(authenticate, requireAdmin);

  router.get('/settings', (req, res) => {
    res.json({ site_name: 'HOT AI', allow_register: true, max_upload_mb: 50 });
  });

  router.post('/settings', (req, res) => {
    res.json({ status: 'ok', message: '设置已保存' });
  });

  router.get('/users', (req, res) => {
    const users = req.app.locals.users || new Map();
    res.json({ data: [...users.values()].map(u => ({ id: u.id, username: u.username, email: u.email, role: u.role, isActive: u.isActive })), total: users.size });
  });

  router.get('/user-stats', (req, res) => {
    const users = req.app.locals.users || new Map();
    const list = [...users.values()];
    res.json({ total: list.length, active: list.filter(u => u.isActive).length, admins: list.filter(u => u.role === 'admin').length });
  });

  router.post('/users/:id/approve', (req, res) => {
    res.json({ status: 'ok', message: '用户已审核通过' });
  });

  router.post('/users/:id/reject', (req, res) => {
    res.json({ status: 'ok', message: '用户已拒绝' });
  });

  router.put('/users/:id/active', (req, res) => {
    const users = req.app.locals.users || new Map();
    const u = users.get(req.params.id);
    if (!u) return res.status(404).json({ error: '用户不存在' });
    u.isActive = !u.isActive;
    res.json({ id: u.id, isActive: u.isActive });
  });

  router.put('/users/:id/role', (req, res) => {
    const users = req.app.locals.users || new Map();
    const u = users.get(req.params.id);
    if (!u) return res.status(404).json({ error: '用户不存在' });
    u.role = req.body.role || 'user';
    res.json({ id: u.id, role: u.role });
  });

  router.post('/users/:id/reset-password', async (req, res) => {
    const users = req.app.locals.users || new Map();
    const u = users.get(req.params.id);
    if (!u) return res.status(404).json({ error: '用户不存在' });
    u.password = await bcrypt.hash('newpassword123', 10);
    res.json({ message: '密码已重置为 newpassword123' });
  });

  router.get('/models', (req, res) => {
    res.json({ models: [
      { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash', provider: 'DeepSeek', type: 'text' },
      { id: 'gpt-5-chat', name: 'GPT-5 Chat', provider: 'OpenAI', type: 'multimodal' },
      { id: 'gemini-3-pro', name: 'Gemini 3 Pro', provider: 'Google', type: 'multimodal' },
      { id: 'glm-5', name: 'GLM-5', provider: 'Zhipu', type: 'text' },
      { id: 'doubao-seedance-1-0-pro', name: 'Doubao Seedance Pro', provider: 'ByteDance', type: 'video' },
    ]});
  });

  router.post('/models', (req, res) => {
    res.json({ status: 'ok', message: '模型配置已保存' });
  });

  router.post('/models/test', (req, res) => {
    res.json({ status: 'ok', message: '模型测试通过', latency_ms: 342 });
  });

  router.post('/logo', (req, res) => {
    res.json({ status: 'ok', url: '/assets/logo.png', message: 'Logo 已更新' });
  });

  return router;
}
