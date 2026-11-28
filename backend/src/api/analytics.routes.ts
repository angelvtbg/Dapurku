import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { getActiveBottlenecks, getPrepTimeAnalytics } from '../services/analytics.service';

const router = Router();

router.use(authenticate);

router.get('/prep-time', async (req, res, next) => {
  try {
    const days = req.query.days ? Math.max(1, Math.min(90, Number(req.query.days))) : 7;
    const analytics = await getPrepTimeAnalytics(days);
    return res.json({ analytics });
  } catch (err) {
    return next(err);
  }
});

router.get('/bottlenecks', async (req, res, next) => {
  try {
    const days = req.query.days ? Math.max(1, Math.min(90, Number(req.query.days))) : 7;
    const data = await getActiveBottlenecks(days);
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

export default router;
