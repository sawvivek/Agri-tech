-- Phase 1: Core users, multi-identifier login, farmer profile preferences, MySQL sessions, notifications & audit trail

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  uuid CHAR(36) NOT NULL UNIQUE,
  display_name VARCHAR(160) NOT NULL,
  preferred_language ENUM('mr', 'hi', 'en') NOT NULL DEFAULT 'mr',
  role ENUM('farmer', 'demo') NOT NULL DEFAULT 'farmer',
  password_hash VARCHAR(255) NOT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  demo_variant ENUM('filled', 'blank') NULL DEFAULT NULL,
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  phone_verified TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_demo_variant (is_demo, demo_variant)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_auth_identifiers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  identifier_type ENUM('email', 'mobile') NOT NULL,
  identifier_value VARCHAR(190) NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  is_demo_only TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_auth_identifier (identifier_type, identifier_value),
  INDEX idx_auth_user (user_id),
  CONSTRAINT fk_auth_identifier_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS farmer_profiles (
  user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  primary_language ENUM('mr', 'hi', 'en') NOT NULL DEFAULT 'mr',
  additional_languages_json JSON NULL,
  onboarding_step INT NOT NULL DEFAULT 1,
  onboarding_completed TINYINT(1) NOT NULL DEFAULT 0,
  state VARCHAR(120) NULL DEFAULT 'Maharashtra',
  district VARCHAR(120) NULL,
  taluka VARCHAR(120) NULL,
  village VARCHAR(160) NULL,
  location_method ENUM('none', 'manual', 'gps', 'demo_synthetic') NOT NULL DEFAULT 'none',
  approx_cultivated_acres DECIMAL(10, 2) NULL,
  primary_objective ENUM('reduce_loss', 'improve_earnings', 'conserve_water', 'maintain_plan', 'balance_risk_return') NULL,
  target_net_income_paise BIGINT NULL,
  ui_theme_preference ENUM('day', 'night', 'sunlight', 'low_light') NOT NULL DEFAULT 'day',
  ui_contrast_level INT NOT NULL DEFAULT 100,
  data_origin ENUM('farmer_reported', 'demo_synthetic', 'verified_source') NOT NULL DEFAULT 'farmer_reported',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_profile_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  expires_at DATETIME NOT NULL,
  data_json MEDIUMTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sessions_expires (expires_at),
  INDEX idx_sessions_user (user_id),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  urgent_enabled TINYINT(1) NOT NULL DEFAULT 1,
  attention_enabled TINYINT(1) NOT NULL DEFAULT 1,
  info_enabled TINYINT(1) NOT NULL DEFAULT 1,
  favourable_enabled TINYINT(1) NOT NULL DEFAULT 1,
  toast_enabled TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_pref_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  category ENUM('urgent', 'attention', 'info', 'favourable') NOT NULL DEFAULT 'info',
  title_text VARCHAR(255) NOT NULL,
  body_text TEXT NOT NULL,
  why_it_matters TEXT NULL,
  what_to_do TEXT NULL,
  decision_deadline_text VARCHAR(160) NULL,
  reliability_label VARCHAR(160) NULL,
  affected_plot_id BIGINT UNSIGNED NULL,
  affected_crop_name VARCHAR(120) NULL,
  related_entity_type VARCHAR(64) NULL,
  related_entity_id BIGINT UNSIGNED NULL,
  dedupe_key VARCHAR(190) NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  is_dismissed TINYINT(1) NOT NULL DEFAULT 0,
  data_origin ENUM('system_rule', 'weather_provider', 'demo_synthetic', 'farmer_reported') NOT NULL DEFAULT 'system_rule',
  source_name VARCHAR(160) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY uq_user_dedupe_alert (user_id, dedupe_key),
  INDEX idx_notif_user_unread (user_id, is_dismissed, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NULL,
  action VARCHAR(64) NOT NULL,
  summary VARCHAR(500) NOT NULL,
  before_json JSON NULL,
  after_json JSON NULL,
  data_origin VARCHAR(40) NOT NULL DEFAULT 'system',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_user_created (user_id, created_at),
  INDEX idx_audit_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
