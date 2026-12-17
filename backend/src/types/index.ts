export type UserRole =
  | 'KOKI'
  | 'HEAD_CHEF'
  | 'PURCHASING'
  | 'OWNER_FINANCE'
  | 'ADMIN'
  | 'TV_KIOSK';

export type OrderStatus =
  | 'QUEUE'
  | 'COOKING'
  | 'READY'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED';

export type OrderSource = 'RESERVATION' | 'WALK_IN' | 'MANUAL';

export type WasteReason = 'SPOILED' | 'EXPIRED' | 'COOKING_FAILED' | 'OTHER';

export type POStatus =
  | 'DRAFT'
  | 'REVIEWED'
  | 'APPROVED'
  | 'ORDERED'
  | 'RECEIVED'
  | 'CANCELLED';

export type NotificationChannel = 'IN_APP' | 'WHATSAPP' | 'EMAIL';

export type StockMovementType =
  | 'ORDER_COMPLETED'
  | 'FOOD_WASTE'
  | 'PO_RECEIVED'
  | 'MANUAL_ADJUST';

export type ExpiryAlertLevel = 'EXPIRED' | 'RED' | 'YELLOW' | 'OK';

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  readOnly?: boolean;
}

export interface KitchenStation {
  id: string;
  code: string;
  name: string;
  target_prep_minutes: number;
  bottleneck_threshold_pct: number;
  active: boolean;
}

export interface MenuIngredientDTO {
  id: string;
  menu_id: string;
  ingredient_id: string;
  ingredient_name: string;
  quantity_per_portion: number;
  unit: string;
  stock_unit: string;
  current_stock: number;
  unit_cost: number;
  is_low_stock: boolean;
  is_removable: boolean;
  days_to_expiry?: number | null;
  expiry_level?: ExpiryAlertLevel;
}

export interface MenuRecord {
  id: string;
  code: string;
  name: string;
  station_id: string;
  station_code?: string;
  station_name?: string;
  standard_duration_minutes: number;
  prep_buffer_minutes: number;
  active: boolean;
  ingredients: MenuIngredientDTO[];
  estimated_portions_available: number | null;
  has_low_stock_ingredient: boolean;
}

export interface OrderItemDTO {
  id: string;
  order_id: string;
  menu_id: string;
  menu_code: string;
  menu_name: string;
  station_id: string;
  station_code: string;
  station_name: string;
  standard_duration_minutes: number;
  prep_buffer_minutes: number;
  quantity: number;
  notes: string;
  excluded_ingredient_ids: string[];
  excluded_ingredient_names: string[];
}

export interface OrderDTO {
  id: string;
  external_order_id: string | null;
  customer_label: string;
  arrival_estimate: string;
  status: OrderStatus;
  start_at: string;
  started_cooking_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  stock_deducted: boolean;
  stock_deducted_at: string | null;
  pause_reason: string | null;
  paused_from_status: 'QUEUE' | 'COOKING' | null;
  source: OrderSource;
  manual_priority: number;
  total_duration_minutes: number;
  priority_score: number;
  seconds_until_start: number;
  is_overdue: boolean;
  is_near_start: boolean;
  stations: string[];
  items: OrderItemDTO[];
  created_at: string;
  updated_at: string;
}

export interface RealtimeEventPayload {
  type:
    | 'order.created'
    | 'order.updated'
    | 'order.status_changed'
    | 'order.cancelled'
    | 'menu.updated'
    | 'schedule.recalculated'
    | 'stock.updated'
    | 'stock.low_alert'
    | 'purchase_order.draft_created'
    | 'analytics.bottleneck_detected'
    | 'waste.recorded'
    | 'settings.updated'
    | 'system.connected';
  timestamp: string;
  data: unknown;
}
