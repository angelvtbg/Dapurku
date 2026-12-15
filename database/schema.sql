-- Dapurku Smart Kitchen Display System (KDS)
-- MySQL / MariaDB (XAMPP) Database Schema

CREATE DATABASE IF NOT EXISTS dapurku
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dapurku;

-- 1. Users & RBAC
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role ENUM('KOKI', 'HEAD_CHEF', 'PURCHASING', 'OWNER_FINANCE', 'ADMIN') NOT NULL,
  email VARCHAR(120) NULL,
  whatsapp_number VARCHAR(32) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Kitchen Stations
CREATE TABLE IF NOT EXISTS kitchen_stations (
  id VARCHAR(36) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  target_prep_minutes INT NOT NULL DEFAULT 10,
  bottleneck_threshold_pct INT NOT NULL DEFAULT 125,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Menus
CREATE TABLE IF NOT EXISTS menus (
  id VARCHAR(36) PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  station_id VARCHAR(36) NOT NULL,
  standard_duration_minutes INT NOT NULL DEFAULT 10,
  prep_buffer_minutes INT NOT NULL DEFAULT 2,
  active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_menus_station FOREIGN KEY (station_id) REFERENCES kitchen_stations(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 4. Reference Suppliers (for PO drafts only; alerts go strictly to purchasing staff)
CREATE TABLE IF NOT EXISTS suppliers (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  contact_info VARCHAR(180) NOT NULL,
  lead_time_days INT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 5. Ingredients & Stock
CREATE TABLE IF NOT EXISTS ingredients (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  unit VARCHAR(24) NOT NULL,
  unit_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  current_stock DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
  reorder_point DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
  default_reorder_qty DECIMAL(12, 3) NOT NULL DEFAULT 10.000,
  nearest_expiry_date DATE NULL,
  default_supplier_id VARCHAR(36) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ingredients_supplier FOREIGN KEY (default_supplier_id) REFERENCES suppliers(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_ingredients_stock (current_stock, reorder_point)
) ENGINE=InnoDB;

-- 6. Menu Ingredients (Bill of Materials / Recipe per portion + unit)
CREATE TABLE IF NOT EXISTS menu_ingredients (
  id VARCHAR(36) PRIMARY KEY,
  menu_id VARCHAR(36) NOT NULL,
  ingredient_id VARCHAR(36) NOT NULL,
  quantity_per_portion DECIMAL(12, 3) NOT NULL,
  unit VARCHAR(24) NOT NULL,
  is_removable TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_menu_ingredient (menu_id, ingredient_id),
  CONSTRAINT fk_mi_menu FOREIGN KEY (menu_id) REFERENCES menus(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_mi_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 7. Orders
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(36) PRIMARY KEY,
  external_order_id VARCHAR(80) NULL UNIQUE,
  idempotency_key VARCHAR(120) NULL UNIQUE,
  customer_label VARCHAR(80) NOT NULL,
  arrival_estimate DATETIME NOT NULL,
  status ENUM('QUEUE', 'COOKING', 'READY', 'PAUSED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'QUEUE',
  start_at DATETIME NOT NULL,
  started_cooking_at DATETIME NULL,
  ready_at DATETIME NULL,
  completed_at DATETIME NULL,
  stock_deducted TINYINT(1) NOT NULL DEFAULT 0,
  stock_deducted_at DATETIME NULL,
  pause_reason VARCHAR(255) NULL,
  paused_from_status ENUM('QUEUE', 'COOKING') NULL,
  source ENUM('RESERVATION', 'WALK_IN', 'MANUAL') NOT NULL DEFAULT 'RESERVATION',
  manual_priority INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_status (status),
  INDEX idx_orders_start_at (start_at),
  INDEX idx_orders_arrival (arrival_estimate)
) ENGINE=InnoDB;

-- 8. Order Items (with checklist excluded_ingredient_ids)
CREATE TABLE IF NOT EXISTS order_items (
  id VARCHAR(36) PRIMARY KEY,
  order_id VARCHAR(36) NOT NULL,
  menu_id VARCHAR(36) NOT NULL,
  station_id VARCHAR(36) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  excluded_ingredient_ids LONGTEXT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_order_items_menu FOREIGN KEY (menu_id) REFERENCES menus(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_items_station FOREIGN KEY (station_id) REFERENCES kitchen_stations(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_order_items_order (order_id),
  INDEX idx_order_items_station (station_id)
) ENGINE=InnoDB;

-- 9. Status Logs (tracks exact prep duration per station)
CREATE TABLE IF NOT EXISTS status_logs (
  id VARCHAR(36) PRIMARY KEY,
  order_id VARCHAR(36) NOT NULL,
  station_id VARCHAR(36) NULL,
  from_status VARCHAR(20) NULL,
  to_status VARCHAR(20) NOT NULL,
  duration_seconds INT NULL,
  changed_by VARCHAR(80) NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_status_logs_order FOREIGN KEY (order_id) REFERENCES orders(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_status_logs_station FOREIGN KEY (station_id) REFERENCES kitchen_stations(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_status_logs_order (order_id),
  INDEX idx_status_logs_station_time (station_id, changed_at)
) ENGINE=InnoDB;

-- 10. Stock Movements Audit Trail (Order deduction, Food Waste, PO Received, Manual)
CREATE TABLE IF NOT EXISTS stock_movements (
  id VARCHAR(36) PRIMARY KEY,
  ingredient_id VARCHAR(36) NOT NULL,
  change_amount DECIMAL(12, 3) NOT NULL,
  unit VARCHAR(24) NOT NULL,
  movement_type ENUM('ORDER_COMPLETED', 'FOOD_WASTE', 'PO_RECEIVED', 'MANUAL_ADJUST') NOT NULL,
  reference_id VARCHAR(36) NULL,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sm_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  INDEX idx_sm_created (created_at),
  INDEX idx_sm_type (movement_type)
) ENGINE=InnoDB;

-- 11. Food Waste & Expiry Loss Logs
CREATE TABLE IF NOT EXISTS food_waste_logs (
  id VARCHAR(36) PRIMARY KEY,
  ingredient_id VARCHAR(36) NOT NULL,
  menu_id VARCHAR(36) NULL,
  quantity_wasted DECIMAL(12, 3) NOT NULL,
  unit VARCHAR(24) NOT NULL,
  reason ENUM('SPOILED', 'EXPIRED', 'COOKING_FAILED', 'OTHER') NOT NULL,
  unit_cost_snapshot DECIMAL(12, 2) NOT NULL,
  estimated_loss_amount DECIMAL(14, 2) NOT NULL,
  recorded_by VARCHAR(80) NOT NULL,
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  CONSTRAINT fk_waste_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_waste_menu FOREIGN KEY (menu_id) REFERENCES menus(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_waste_recorded_at (recorded_at),
  INDEX idx_waste_reason (reason)
) ENGINE=InnoDB;

-- 12. Purchase Order Drafts (Auto-Replenishment -> Purchasing Staff)
CREATE TABLE IF NOT EXISTS purchase_order_drafts (
  id VARCHAR(36) PRIMARY KEY,
  po_number VARCHAR(40) NOT NULL UNIQUE,
  supplier_id VARCHAR(36) NULL,
  trigger_type ENUM('AUTO_REORDER', 'MANUAL') NOT NULL DEFAULT 'AUTO_REORDER',
  status ENUM('DRAFT', 'REVIEWED', 'APPROVED', 'ORDERED', 'RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
  items_json LONGTEXT NOT NULL,
  total_estimated_cost DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  notified_to_role VARCHAR(40) NOT NULL DEFAULT 'PURCHASING',
  notification_channel ENUM('IN_APP', 'WHATSAPP', 'EMAIL') NOT NULL DEFAULT 'IN_APP',
  notification_status ENUM('PENDING', 'DELIVERED', 'FAILED') NOT NULL DEFAULT 'DELIVERED',
  idempotency_key VARCHAR(120) NULL UNIQUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notified_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_po_status (status),
  INDEX idx_po_created (created_at)
) ENGINE=InnoDB;

-- 13. Purchasing Notifications Log (Strictly Internal to Purchasing Staff)
CREATE TABLE IF NOT EXISTS purchasing_notifications (
  id VARCHAR(36) PRIMARY KEY,
  po_draft_id VARCHAR(36) NULL,
  ingredient_id VARCHAR(36) NULL,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  channel ENUM('IN_APP', 'WHATSAPP', 'EMAIL') NOT NULL DEFAULT 'IN_APP',
  recipient VARCHAR(160) NOT NULL,
  delivery_status ENUM('DELIVERED', 'FAILED', 'LOGGED_MOCK') NOT NULL DEFAULT 'DELIVERED',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_po FOREIGN KEY (po_draft_id) REFERENCES purchase_order_drafts(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_notif_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_notif_created (created_at),
  INDEX idx_notif_read (is_read)
) ENGINE=InnoDB;

-- 14. Station Prep Metrics (Aggregated hourly analytics for Bottleneck detection)
CREATE TABLE IF NOT EXISTS station_prep_metrics (
  id VARCHAR(36) PRIMARY KEY,
  station_id VARCHAR(36) NOT NULL,
  metric_date DATE NOT NULL,
  hour_bucket INT NOT NULL,
  completed_orders_count INT NOT NULL DEFAULT 0,
  avg_prep_seconds INT NOT NULL DEFAULT 0,
  p90_prep_seconds INT NOT NULL DEFAULT 0,
  is_bottleneck TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_station_date_hour (station_id, metric_date, hour_bucket),
  CONSTRAINT fk_metrics_station FOREIGN KEY (station_id) REFERENCES kitchen_stations(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- 15. Kitchen Settings
CREATE TABLE IF NOT EXISTS kitchen_settings (
  key_name VARCHAR(80) PRIMARY KEY,
  value_text VARCHAR(255) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
