import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { JWT_SECRET } from '../config/index.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

export default function authRouter(users) {
  const router = Router();

  function genToken(user) {
    return jwt.sign(
      { id: user.id, username: user.username, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
  }

  router.post('/register', async (req, res) => {
    const { username, email, password } = req.body || {};
    if (!username || !email || !password) {
      return res.status(400).json({ error: '用户名、邮箱和密码为必填项' });
    }
    if ([...users.values()].find(u => u.email === email)) {
      return res.status(409).json({ error: '该邮箱已被注册' });
    }
    const id = uuidv4();
    const hash = await bcrypt.hash(password, 10);
    const user = { id, username, email, password: hash, role: 'user', isActive: true };
    users.set(id, user);
    const token = genToken(user);
    res.status(201).json({ token, user: { id, username, email, role: user.role } });
  });

  router.post('/login', async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: '邮箱和密码为必填项' });
    }
    const user = [...users.values()].find(u => u.email === email);
    if (!user) return res.status(401).json({ error: '邮箱或密码错误' });
    if (!user.isActive) return res.status(403).json({ error: '账号已被禁用' });
    const match = await bcrypt.compare(password, user.password || '');
    if (!match) return res.status(401).json({ error: '邮箱或密码错误' });
    const token = genToken(user);
    res.json({ token, user: { id: user.id, username: user.username, email: user.email, role: user.role } });
  });

  router.get('/me', authenticate, (req, res) => {
    const user = users.get(req.user.id);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    res.json({ id: user.id, username: user.username, email: user.email, role: user.role, isActive: user.isActive });
  });

  router.post('/change-password', authenticate, async (req, res) => {
    const { oldPassword, newPassword } = req.body || {};
    const user = users.get(req.user.id);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    const match = await bcrypt.compare(oldPassword, user.password || '');
    if (!match) return res.status(400).json({ error: '原密码错误' });
    user.password = await bcrypt.hash(newPassword, 10);
    res.json({ message: '密码修改成功' });
  });

  router.get('/users/:id', authenticate, requireAdmin, (req, res) => {
    const user = users.get(req.params.id);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    res.json({ id: user.id, username: user.username, email: user.email, role: user.role, isActive: user.isActive });
  });

  router.put('/users/:id/toggle-active', authenticate, requireAdmin, (req, res) => {
    const user = users.get(req.params.id);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    user.isActive = !user.isActive;
    res.json({ id: user.id, isActive: user.isActive });
  });

  return router;
}
