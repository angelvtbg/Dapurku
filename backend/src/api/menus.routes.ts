import { Router } from 'express';
import { authenticate, requireRoles, requireWritable } from '../middleware/auth.middleware';
import {
  createMenu,
  deleteMenu,
  listMenus,
  replaceMenuIngredients,
  updateMenu,
} from '../services/menu.service';
import {
  createMenuSchema,
  replaceMenuIngredientsSchema,
  updateMenuSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const activeOnly = req.query.active_only === 'true';
    const menus = await listMenus(!activeOnly);
    return res.json({ menus });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireWritable, requireRoles(['HEAD_CHEF']), async (req, res, next) => {
  try {
    const parsed = createMenuSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const created = await createMenu(parsed.data);
    return res.status(201).json({ menu: created });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', requireWritable, requireRoles(['HEAD_CHEF']), async (req, res, next) => {
  try {
    const parsed = updateMenuSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const updated = await updateMenu(String(req.params.id), parsed.data);
    if (!updated) {
      return res.status(404).json({ error: 'MENU_NOT_FOUND', message: 'Menu tidak ditemukan.' });
    }
    return res.json({ menu: updated });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireWritable, requireRoles(['HEAD_CHEF']), async (req, res, next) => {
  try {
    const deleted = await deleteMenu(String(req.params.id));
    if (!deleted) {
      return res.status(404).json({ error: 'MENU_NOT_FOUND', message: 'Menu tidak ditemukan.' });
    }
    return res.json({ message: 'Menu berhasil dihapus tanpa menghapus riwayat masak.', menu: deleted });
  } catch (err) {
    return next(err);
  }
});

router.put(
  '/:id/ingredients',
  requireWritable,
  requireRoles(['HEAD_CHEF', 'PURCHASING']),
  async (req, res, next) => {
    try {
      const parsed = replaceMenuIngredientsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const updated = await replaceMenuIngredients(String(req.params.id), parsed.data.ingredients);
      if (!updated) {
        return res.status(404).json({ error: 'MENU_NOT_FOUND', message: 'Menu tidak ditemukan.' });
      }
      return res.json({ menu: updated });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;