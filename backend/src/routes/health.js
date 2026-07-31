import { Router } from 'express';

export default function healthRouter() {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json({
      status: 'healthy',
      service: 'HOT AI',
      version: '2.2.0',
      build_time: new Date().toISOString(),
    });
  });
  return router;
}
