import {
  AuthUser,
  BottleneckResponse,
  FoodWasteLog,
  FoodWasteReport,
  Ingredient,
  KitchenStation,
  MenuItem,
  Order,
  OrderSource,
  OrderStockDeduction,
  POStatus,
  PrepTimeAnalytics,
  PurchaseOrderDraft,
  PurchasingNotification,
  StockMovement,
  Supplier,
  WasteReason,
} from '@/types';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const WS_BASE_URL = process.env.NEXT_PUBLIC_REALTIME_URL || 'ws://localhost:4000';
export const KIOSK_READONLY_TOKEN =
  process.env.NEXT_PUBLIC_KIOSK_TOKEN || 'dapurku-tv-kiosk-readonly-2026';

const TOKEN_STORAGE_KEY = 'dapurku_auth_token';
const USER_STORAGE_KEY = 'dapurku_auth_user';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setStoredSession(token: string, user: AuthUser) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function clearStoredSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

interface FetchOptions extends RequestInit {
  kioskReadOnly?: boolean;
}

async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { kioskReadOnly, headers, ...rest } = options;
  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (kioskReadOnly) {
    reqHeaders['X-Kiosk-Token'] = KIOSK_READONLY_TOKEN;
  } else {
    const token = getStoredToken();
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    } else {
      reqHeaders['X-Kiosk-Token'] = KIOSK_READONLY_TOKEN;
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: reqHeaders,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  login: async (username: string, password: string) => {
    const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setStoredSession(data.token, data.user);
    return data;
  },

  ensureLocalDemoSession: async (): Promise<AuthUser> => {
    const existing = getStoredUser();
    const token = getStoredToken();
    if (existing && token) return existing;
    const data = await api.login('admin', 'dapurku123');
    return data.user;
  },

  health: () =>
    apiFetch<{ status: string; database: string; realtime_clients: number }>('/api/health'),

  // Orders
  getOrders: (params?: { station?: string; includeHistory?: boolean; kioskReadOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.station && params.station !== 'ALL') qs.set('station', params.station);
    if (params?.includeHistory) qs.set('include_history', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ orders: Order[] }>(`/api/orders${suffix}`, {
      kioskReadOnly: params?.kioskReadOnly,
    });
  },

  createManualOrder: (payload: {
    customer_label: string;
    arrival_estimate?: string;
    source: OrderSource;
    items: {
      menu_id: string;
      quantity: number;
      excluded_ingredient_ids?: string[];
    }[];
  }) =>
    apiFetch<{ order: Order }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateOrderStatus: (
    id: string,
    status: 'QUEUE' | 'COOKING' | 'READY' | 'COMPLETED' | 'CANCELLED'
  ) =>
    apiFetch<{ order: Order; stock_deduction: OrderStockDeduction | null }>(
      `/api/orders/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),

  pauseOrder: (id: string, pause_reason: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${id}/pause`, {
      method: 'POST',
      body: JSON.stringify({ pause_reason }),
    }),

  resumeOrder: (id: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${id}/resume`, { method: 'POST' }),

  // Stations & Menus + Recipes
  getStations: (kioskReadOnly = false) =>
    apiFetch<{ stations: KitchenStation[] }>('/api/stations', { kioskReadOnly }),

  getMenus: (kioskReadOnly = false) =>
    apiFetch<{ menus: MenuItem[] }>('/api/menus', { kioskReadOnly }),

  createMenu: (payload: {
    name: string;
    station_id: string;
    standard_duration_minutes: number;
    prep_buffer_minutes: number;
    ingredients?: {
      ingredient_id: string;
      quantity_per_portion: number;
      unit: string;
      is_removable?: boolean;
    }[];
  }) =>
    apiFetch<{ menu: MenuItem }>('/api/menus', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMenu: (
    id: string,
    payload: Partial<{
      name: string;
      station_id: string;
      standard_duration_minutes: number;
      prep_buffer_minutes: number;
      active: boolean;
    }>
  ) =>
    apiFetch<{ menu: MenuItem }>(`/api/menus/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteMenu: (id: string) =>
    apiFetch<{ message: string; menu: { id: string; name: string; deleted: boolean } }>(
      `/api/menus/${id}`,
      {
        method: 'DELETE',
      }
    ),

  updateMenuIngredients: (
    menuId: string,
    ingredients: {
      ingredient_id: string;
      quantity_per_portion: number;
      unit: string;
      is_removable: boolean;
    }[]
  ) =>
    apiFetch<{ menu: MenuItem }>(`/api/menus/${menuId}/ingredients`, {
      method: 'PUT',
      body: JSON.stringify({ ingredients }),
    }),

  // Food Waste & Expiry Loss Report (by Ingredient OR by Menu)
  getWasteLogs: (days = 30, reason = 'ALL') =>
    apiFetch<{ logs: FoodWasteLog[] }>(`/api/waste-logs?days=${days}&reason=${reason}`),

  recordWaste: (payload: {
    ingredient_id: string;
    quantity_wasted: number;
    unit?: string;
    reason: WasteReason;
    notes?: string;
  }) =>
    apiFetch<{
      waste: FoodWasteLog;
      stock_update: {
        ingredient: Ingredient;
        auto_po: { created: boolean; draft: PurchaseOrderDraft } | null;
      };
    }>('/api/waste-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  recordMenuWaste: (payload: {
    menu_id: string;
    portions_wasted: number;
    reason: WasteReason;
    notes?: string;
  }) =>
    apiFetch<{
      menu_id: string;
      menu_name: string;
      portions_wasted: number;
      total_loss_amount: number;
      waste_logs: FoodWasteLog[];
      triggered_pos: PurchaseOrderDraft[];
    }>('/api/waste-logs/by-menu', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getWasteReport: (days = 7) =>
    apiFetch<{ report: FoodWasteReport }>(`/api/reports/food-waste?days=${days}`),

  // Smart Auto-Replenishment & Purchasing Alert
  getIngredients: (kioskReadOnly = false) =>
    apiFetch<{ ingredients: Ingredient[] }>('/api/ingredients', { kioskReadOnly }),

  createIngredient: (payload: {
    name: string;
    unit: string;
    unit_cost: number;
    current_stock: number;
    reorder_point: number;
    default_reorder_qty: number;
    nearest_expiry_date?: string | null;
    default_supplier_id?: string | null;
  }) =>
    apiFetch<{
      ingredient: Ingredient;
      auto_po: { created: boolean; draft: PurchaseOrderDraft } | null;
    }>('/api/ingredients', { method: 'POST', body: JSON.stringify(payload) }),

  updateIngredientStock: (
    id: string,
    payload: Partial<{
      current_stock: number;
      delta: number;
      reorder_point: number;
      default_reorder_qty: number;
      unit_cost: number;
      nearest_expiry_date: string | null;
    }>
  ) =>
    apiFetch<{
      ingredient: Ingredient;
      auto_po: { created: boolean; draft: PurchaseOrderDraft } | null;
    }>(`/api/ingredients/${id}/stock`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getStockMovements: (limit = 40) =>
    apiFetch<{ movements: StockMovement[] }>(`/api/stock-movements?limit=${limit}`),

  getSuppliers: () => apiFetch<{ suppliers: Supplier[] }>('/api/suppliers'),

  createSupplier: (payload: { name: string; contact_info: string; lead_time_days: number }) =>
    apiFetch<{ supplier: Supplier }>('/api/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPurchaseOrders: () =>
    apiFetch<{ purchase_orders: PurchaseOrderDraft[] }>('/api/purchase-orders'),

  updatePurchaseOrderStatus: (id: string, status: POStatus) =>
    apiFetch<{ purchase_order: PurchaseOrderDraft }>(`/api/purchase-orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  resendPurchasingAlert: (id: string) =>
    apiFetch<{ po: PurchaseOrderDraft }>(`/api/purchase-orders/${id}/notify-purchasing`, {
      method: 'POST',
    }),

  getPurchasingNotifications: (limit = 30) =>
    apiFetch<{ notifications: PurchasingNotification[] }>(
      `/api/purchasing-notifications?limit=${limit}`
    ),

  markNotificationRead: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/purchasing-notifications/${id}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: () =>
    apiFetch<{ ok: boolean }>('/api/purchasing-notifications/read-all', { method: 'POST' }),

  // Kitchen Bottleneck & Prep-Time Analytics
  getPrepTimeAnalytics: (days = 7) =>
    apiFetch<{ analytics: PrepTimeAnalytics }>(`/api/analytics/prep-time?days=${days}`),

  getBottlenecks: (days = 7, kioskReadOnly = false) =>
    apiFetch<BottleneckResponse>(`/api/analytics/bottlenecks?days=${days}`, { kioskReadOnly }),

  // Settings
  getSettings: (kioskReadOnly = false) =>
    apiFetch<{ settings: Record<string, string> }>('/api/settings', { kioskReadOnly }),

  updateSettings: (payload: Record<string, string | number | boolean>) =>
    apiFetch<{ settings: Record<string, string> }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
