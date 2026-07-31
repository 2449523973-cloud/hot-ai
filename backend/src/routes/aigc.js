import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';

const materials = new Map();
const materialTasks = new Map();

export default function aigcRouter() {
  const router = Router();

  // Image generation
  router.post('/image', authenticate, (req, res) => {
    const { prompt, model, count = 1, resolution = '1024x1024' } = req.body || {};
    if (!prompt) return res.status(400).json({ error: 'prompt 为必填项' });
    const images = Array.from({ length: count }, (_, i) => ({
      id: uuidv4(), url: `https://picsum.photos/1024/1024?random=${Date.now() + i}`,
      prompt, model: model || 'gpt-5-chat', resolution,
    }));
    res.json({ status: 'ok', images, model: model || 'gpt-5-chat', provider: 'demo' });
  });

  // Video generation
  router.post('/video', authenticate, (req, res) => {
    const { prompt, model, duration = 5, resolution = '1080p' } = req.body || {};
    if (!prompt) return res.status(400).json({ error: 'prompt 为必填项' });
    res.json({
      status: 'ok', video_id: uuidv4(), prompt,
      model: model || 'doubao-seedance-1-0-pro', duration, resolution,
      url: null, message: '演示环境不实际生成视频',
    });
  });

  // Video models list
  router.get('/video/models', authenticate, (_req, res) => {
    res.json({
      models: [
        { id: 'doubao-seedance-1-0-pro', name: 'Doubao Seedance 1.0 Pro', type: 'video' },
        { id: 'doubao-seedance-1-0-lite', name: 'Doubao Seedance 1.0 Lite', type: 'video' },
        { id: 'gpt-5-chat', name: 'GPT-5 Chat', type: 'multimodal' },
        { id: 'gemini-3-pro-preview', name: 'Gemini 3 Pro Preview', type: 'multimodal' },
      ],
    });
  });

  // Text generation
  router.post('/text', authenticate, (req, res) => {
    const { prompt, model } = req.body || {};
    if (!prompt) return res.status(400).json({ error: 'prompt 为必填项' });
    res.json({
      status: 'ok', text: `[演示] AI 回复: ${prompt.substring(0, 100)}...`,
      model: model || 'deepseek-v4-flash', usage: { prompt_tokens: prompt.length, completion_tokens: 50 },
    });
  });

  // Liveness validate
  router.post('/liveness-validate', authenticate, (req, res) => {
    res.json({ status: 'ok', valid: true, score: 0.95, message: '活体检测通过（演示）' });
  });

  // Material create
  router.post('/material/create', authenticate, (req, res) => {
    const taskId = uuidv4();
    materialTasks.set(taskId, { TaskId: taskId, TaskStatus: 'PROCESSING', AssetId: null });
    // Simulate async completion
    setTimeout(() => {
      const assetId = uuidv4();
      materialTasks.set(taskId, { TaskId: taskId, TaskStatus: 'SUCCESS', AssetId: assetId });
    }, 2000);
    res.json({ status: 'ok', TaskId: taskId });
  });

  // Material task query
  router.get('/material/task', authenticate, (req, res) => {
    const t = materialTasks.get(req.query.task_id);
    if (!t) return res.json({ status: 'ok', TaskStatus: 'PENDING', AssetId: null });
    res.json({ status: 'ok', TaskStatus: t.TaskStatus, AssetId: t.AssetId });
  });

  // Material delete
  router.post('/material/delete', authenticate, (req, res) => {
    res.json({ status: 'ok', message: '素材已删除' });
  });

  return router;
}
