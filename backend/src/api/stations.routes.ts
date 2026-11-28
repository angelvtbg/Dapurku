import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { listStations } from '../services/menu.service';

const router = Router();

router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const stations = await listStations();
    return res.json({ stations });
  } catch (err) {
    return next(err);
  }
});

export default router;
