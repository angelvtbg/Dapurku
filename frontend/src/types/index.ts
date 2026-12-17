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
export type POStatus = 'DRAFT' | 'REVIEWED' | 'APPROVED' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';
export type StockMovementType = 'ORDER_COMPLETED' | 'FOOD_WASTE' | 'PO_RECEIVED' | 'MANUAL_ADJUST';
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

export interface MenuIngredient {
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

export interface MenuItem {
  id: string;
  code: string;
  name: string;
  station_id: string;
  station_code: string;
  station_name: string;
  standard_duration_minutes: number;
  prep_buffer_minutes: number;
  active: boolean;
  ingredients: MenuIngredient[];
  estimated_portions_available: number | null;
  has_low_stock_ingredient: boolean;
}

export interface OrderItem {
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

export interface Order {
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
  items: OrderItem[];
  created_at: string;
  updated_at: string;
}

export interface OrderStockDeduction {
  already_deducted: boolean;
  deducted: {
    ingredient_id: string;
    ingredient_name: string;
    deducted_amount: number;
    unit: string;
    remaining_stock: number;
    is_low_stock: boolean;
  }[];
  triggered_pos: PurchaseOrderDraft[];
}

export interface Supplier {
  id: string;
  name: string;
  contact_info: string;
  lead_time_days: number;
}

export interface IngredientMenuUsage {
  menu_id: string;
  menu_name: string;
  quantity_per_portion: number;
  unit: string;
}

export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  unit_cost: number;
  current_stock: number;
  reorder_point: number;
  default_reorder_qty: number;
  nearest_expiry_date: string | null;
  default_supplier_id: string | null;
  supplier_name: string | null;
  supplier_contact: string | null;
  supplier_lead_time_days: number | null;
  is_low_stock: boolean;
  days_to_expiry: number | null;
  expiry_level: ExpiryAlertLevel;
  is_expiring_soon: boolean;
  used_in_menus: IngredientMenuUsage[];
}

export interface StockMovement {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  change_amount: number;
  unit: string;
  movement_type: StockMovementType;
  reference_id: string | null;
  notes: string;
  created_at: string;
}

export interface POItem {
  ingredient_id: string;
  ingredient_name: string;
  current_stock: number;
  reorder_point: number;
  qty: number;
  unit: string;
  unit_cost: number;
  estimated_subtotal: number;
}

export interface PurchaseOrderDraft {
  id: string;
  po_number: string;
  supplier_id: string | null;
  supplier_name: string | null;
  supplier_contact: string | null;
  trigger_type: 'AUTO_REORDER' | 'MANUAL';
  status: POStatus;
  items: POItem[];
  total_estimated_cost: number;
  notified_to_role: string;
  notification_channel: 'IN_APP' | 'WHATSAPP' | 'EMAIL';
  notification_status: 'PENDING' | 'DELIVERED' | 'FAILED';
  created_at: string;
  notified_at: string | null;
}

export interface PurchasingNotification {
  id: string;
  po_draft_id: string | null;
  ingredient_id: string | null;
  title: string;
  message: string;
  channel: 'IN_APP' | 'WHATSAPP' | 'EMAIL';
  recipient: string;
  delivery_status: 'DELIVERED' | 'FAILED' | 'LOGGED_MOCK';
  is_read: boolean;
  created_at: string;
}

export interface FoodWasteLog {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  menu_id: string | null;
  menu_name: string | null;
  quantity_wasted: number;
  unit: string;
  reason: WasteReason;
  unit_cost_snapshot: number;
  estimated_loss_amount: number;
  recorded_by: string;
  recorded_at: string;
  notes: string;
}

export interface FoodWasteReport {
  period_days: number;
  summary: {
    total_loss_amount: number;
    total_incidents: number;
    expiring_soon_count: number;
    expiring_red_count: number;
    expiring_yellow_count: number;
  };
  by_reason: {
    reason: WasteReason;
    incidents_count: number;
    total_loss: number;
    share_pct: number;
  }[];
  top_drivers: {
    ingredient_id: string;
    ingredient_name: string;
    unit: string;
    incidents_count: number;
    total_quantity_wasted: number;
    total_loss: number;
  }[];
  daily_trend: {
    date: string;
    incidents_count: number;
    total_loss: number;
  }[];
  expiring_soon: {
    id: string;
    name: string;
    current_stock: number;
    unit: string;
    potential_loss: number;
    nearest_expiry_date: string;
    days_left: number;
    expiry_level: ExpiryAlertLevel;
  }[];
  recommendations: {
    ingredient_id: string;
    ingredient_name: string;
    total_wasted: number;
    unit: string;
    total_loss: number;
    suggested_reduction_pct: number;
    suggested_next_week_qty: number;
    action_text: string;
  }[];
}

export interface StationAnalyticsItem {
  station_id: string;
  station_code: string;
  station_name: string;
  target_prep_minutes: number;
  bottleneck_threshold_pct: number;
  total_orders: number;
  avg_prep_seconds: number;
  avg_prep_minutes: number;
  peak_p90_minutes: number;
  deviation_pct: number;
  bottleneck_hours: number;
  is_bottleneck: boolean;
}

export interface HourlyPrepMetric {
  station_id: string;
  station_code: string;
  station_name: string;
  hour_bucket: number;
  hour_label: string;
  completed_orders_count: number;
  avg_prep_seconds: number;
  avg_prep_minutes: number;
  p90_prep_minutes: number;
  target_prep_minutes: number;
  deviation_pct: number;
  is_bottleneck: boolean;
}

export interface MenuPrepAnalyticsItem {
  menu_id: string;
  menu_code: string;
  menu_name: string;
  station_id: string;
  station_code: string;
  station_name: string;
  standard_duration_minutes: number;
  prep_buffer_minutes: number;
  target_total_minutes: number;
  completed_orders_count: number;
  total_portions: number;
  avg_prep_minutes: number;
  deviation_pct: number;
  is_bottleneck: boolean;
}

export interface PrepTimeAnalytics {
  period_days: number;
  summary: {
    total_completed_orders: number;
    overall_avg_prep_minutes: number;
    active_bottleneck_stations: number;
    bottleneck_threshold_pct?: number;
  };
  stations: StationAnalyticsItem[];
  hourly: HourlyPrepMetric[];
  menus: MenuPrepAnalyticsItem[];
}

export interface BottleneckSlot {
  station_id: string;
  station_code: string;
  station_name: string;
  hour_bucket: number;
  hour_label: string;
  avg_prep_minutes: number;
  target_prep_minutes: number;
  deviation_pct: number;
  completed_orders_count: number;
  recommendation: string;
}

export interface BottleneckResponse {
  summary_banner: string | null;
  count: number;
  bottlenecks: BottleneckSlot[];
  stations_summary: StationAnalyticsItem[];
}
