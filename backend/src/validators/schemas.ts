import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const orderItemInputSchema = z.object({
  menu_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().max(255).optional().default(''),
  excluded_ingredient_ids: z.array(z.string().min(1)).optional().default([]),
});

export const inboundOrderSchema = z.object({
  external_order_id: z.string().min(1).max(80),
  customer_label: z.string().min(1).max(80),
  arrival_estimate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), {
    message: 'arrival_estimate harus berupa format tanggal/waktu ISO yang valid',
  }),
  source: z.enum(['RESERVATION', 'WALK_IN', 'MANUAL']).default('RESERVATION'),
  items: z.array(orderItemInputSchema).min(1),
});

export const manualOrderSchema = z.object({
  customer_label: z.string().min(1).max(80),
  arrival_estimate: z.string().optional(),
  source: z.enum(['RESERVATION', 'WALK_IN', 'MANUAL']).default('WALK_IN'),
  manual_priority: z.number().int().min(-100).max(100).optional().default(0),
  items: z.array(orderItemInputSchema).min(1),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['QUEUE', 'COOKING', 'READY', 'COMPLETED', 'CANCELLED']),
});

export const pauseOrderSchema = z.object({
  pause_reason: z.string().min(2).max(255),
});

export const menuIngredientInputSchema = z.object({
  ingredient_id: z.string().min(1),
  quantity_per_portion: z.number().positive(),
  unit: z.string().min(1).max(24),
  is_removable: z.boolean().optional().default(true),
});

export const createMenuSchema = z.object({
  code: z.string().min(2).max(64).optional(),
  name: z.string().min(2).max(120),
  station_id: z.string().min(1),
  standard_duration_minutes: z.number().int().min(1).max(180),
  prep_buffer_minutes: z.number().int().min(0).max(60).default(2),
  active: z.boolean().optional().default(true),
  ingredients: z.array(menuIngredientInputSchema).optional().default([]),
});

export const updateMenuSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  station_id: z.string().min(1).optional(),
  standard_duration_minutes: z.number().int().min(1).max(180).optional(),
  prep_buffer_minutes: z.number().int().min(0).max(60).optional(),
  active: z.boolean().optional(),
  ingredients: z.array(menuIngredientInputSchema).optional(),
});

export const replaceMenuIngredientsSchema = z.object({
  ingredients: z.array(menuIngredientInputSchema),
});

export const createWasteLogSchema = z.object({
  ingredient_id: z.string().min(1),
  quantity_wasted: z.number().positive(),
  unit: z.string().min(1).max(24).optional(),
  reason: z.enum(['SPOILED', 'EXPIRED', 'COOKING_FAILED', 'OTHER']),
  notes: z.string().max(255).optional().default(''),
});

export const createMenuWasteSchema = z.object({
  menu_id: z.string().min(1),
  portions_wasted: z.number().int().min(1).max(50),
  reason: z.enum(['SPOILED', 'EXPIRED', 'COOKING_FAILED', 'OTHER']).default('COOKING_FAILED'),
  notes: z.string().max(255).optional().default(''),
});

export const updateStockSchema = z.object({
  current_stock: z.number().min(0).optional(),
  delta: z.number().optional(),
  reorder_point: z.number().min(0).optional(),
  default_reorder_qty: z.number().positive().optional(),
  unit_cost: z.number().min(0).optional(),
  nearest_expiry_date: z.string().nullable().optional(),
});

export const createIngredientSchema = z.object({
  name: z.string().min(2).max(120),
  unit: z.string().min(1).max(24),
  unit_cost: z.number().min(0),
  current_stock: z.number().min(0),
  reorder_point: z.number().min(0),
  default_reorder_qty: z.number().positive(),
  nearest_expiry_date: z.string().nullable().optional(),
  default_supplier_id: z.string().nullable().optional(),
});

export const createSupplierSchema = z.object({
  name: z.string().min(2).max(120),
  contact_info: z.string().min(2).max(180),
  lead_time_days: z.number().int().min(0).max(60).default(1),
});

export const updatePOStatusSchema = z.object({
  status: z.enum(['DRAFT', 'REVIEWED', 'APPROVED', 'ORDERED', 'RECEIVED', 'CANCELLED']),
});

export const updateSettingsSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean()])
);
