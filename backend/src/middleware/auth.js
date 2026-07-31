import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/index.js';

// ponytail: 内存用户表，换数据库时替换
const users = new Map();
const adminUser = {
  id: 'admin-001',
  username: 'admin',
  email: 'admin@hotai.com',
  password: null, // bcrypt hash
  role: 'admin',
  isActive: true,
};

export function seedUsers() {
  return { users, adminUser };
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未提供认证令牌' });
  }
  try {
    const token = header.split(' ')[1];
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: '认证令牌无效或已过期' });
  }
}

export function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    } catch { /* ignore invalid token */ }
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: '需要管理员权限' });
  }
  next();
}
