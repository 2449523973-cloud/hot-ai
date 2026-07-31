import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import bcrypt from 'bcryptjs';
import { PORT, NODE_ENV } from './config/index.js';
import { seedUsers } from './middleware/auth.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import dashboardRouter from './routes/dashboard.js';
import heroRouter from './routes/hero.js';
import trendingRouter from './routes/trending.js';
import contentsRouter from './routes/contents.js';
import mediaRouter from './routes/media.js';
import tasksRouter from './routes/tasks.js';
import templatesRouter from './routes/templates.js';
import accountsRouter from './routes/accounts.js';
import aigcRouter from './routes/aigc.js';
import aiRouter from './routes/ai.js';
import chatRouter from './routes/chat.js';
import editRouter from './routes/edit.js';
import parseLinkRouter from './routes/parse-link.js';
import publishRouter from './routes/publish.js';
import adminRouter from './routes/admin.js';
import agentRouter from './routes/agent.js';
import websiteRouter from './routes/website.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Seed & init
const { users, adminUser } = seedUsers();

async function seedAdmin() {
  const hash = await bcrypt.hash('admin123', 10);
  adminUser.password = hash;
  users.set(adminUser.id, adminUser);
  console.log('✅ 默认管理员: admin@hotai.com / admin123');
}
await seedAdmin();

// Share users map across routes
app.locals.users = users;

// Health check
app.use('/health', healthRouter());

// Auth routes (no /api/social prefix)
const auth = authRouter(users);
app.use('/auth', auth);

// API routes under /api/social
const api = express.Router();
api.use('/dashboard', dashboardRouter());
api.use('/hero', heroRouter());
api.use('/trending', trendingRouter());
api.use('/contents', contentsRouter());
api.use('/media', mediaRouter());
api.use('/tasks', tasksRouter());
api.use('/templates', templatesRouter());
api.use('/accounts', accountsRouter());
api.use('/aigc', aigcRouter());
api.use('/ai', aiRouter());
api.use('/chat', chatRouter());
api.use('/edit', editRouter());
api.use('/parse-link', parseLinkRouter());
api.use('/publish', publishRouter());
api.use('/admin', adminRouter());
api.use('/agent', agentRouter());
api.use('/website', websiteRouter());

app.use('/api/social', api);

// Serve frontend in production
if (NODE_ENV === 'production') {
  const frontendPath = path.resolve(__dirname, '../../frontend');
  app.use(express.static(frontendPath));
  app.get('*', (_req, res) => res.sendFile(path.join(frontendPath, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`🔥 HOT AI v2.2.0 → http://localhost:${PORT}`);
  console.log(`📋 Health: http://localhost:${PORT}/health`);
  console.log(`🌐 API:    http://localhost:${PORT}/api/social`);
});

export default app;
