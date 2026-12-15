-- Phase 3: Verified Source Registry, Crop Catalogue, Regional Rules & Versioned Comparative Farm Plans

CREATE TABLE IF NOT EXISTS source_registry (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  source_code VARCHAR(64) NOT NULL UNIQUE,
  organization VARCHAR(190) NOT NULL,
  title VARCHAR(255) NOT NULL,
  url VARCHAR(500) NULL,
  publication_date VARCHAR(40) NULL,
  coverage_region VARCHAR(190) NOT NULL,
  source_type ENUM('icar_crida', 'agri_university', 'state_agri', 'illustrative_demo') NOT NULL,
  verification_status ENUM('verified', 'conditional', 'illustrative_demo', 'unavailable') NOT NULL DEFAULT 'verified',
  limitations TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crop_catalog (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  crop_code VARCHAR(64) NOT NULL UNIQUE,
  name_en VARCHAR(120) NOT NULL,
  name_mr VARCHAR(120) NOT NULL,
  name_hi VARCHAR(120) NOT NULL,
  category ENUM('oilseed', 'pulse', 'cereal', 'cash_crop', 'intercrop', 'other') NOT NULL,
  supports_intercrop TINYINT(1) NOT NULL DEFAULT 0,
  default_seasons_json JSON NOT NULL,
  icon_key VARCHAR(40) NOT NULL DEFAULT 'sprout',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crop_seasons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  season_code ENUM('Kharif', 'Rabi', 'Summer', 'Perennial') NOT NULL UNIQUE,
  label_en VARCHAR(80) NOT NULL,
  label_mr VARCHAR(80) NOT NULL,
  label_hi VARCHAR(80) NOT NULL,
  typical_months VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crop_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rule_code VARCHAR(80) NOT NULL UNIQUE,
  crop_id BIGINT UNSIGNED NOT NULL,
  variety VARCHAR(190) NULL,
  season ENUM('Kharif', 'Rabi', 'Summer', 'Perennial') NOT NULL,
  state VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  district VARCHAR(120) NULL,
  agro_zone VARCHAR(120) NULL,
  soil_constraints_json JSON NULL,
  water_requirement_level ENUM('rainfed_low', 'rainfed_medium', 'supplemental_irrigation', 'high_irrigation', 'unknown') NOT NULL DEFAULT 'unknown',
  water_mm_min INT NULL,
  water_mm_max INT NULL,
  duration_days_min INT NULL,
  duration_days_max INT NULL,
  sowing_window VARCHAR(160) NULL,
  harvest_window VARCHAR(160) NULL,
  constraints_text TEXT NULL,
  illustrative_cost_per_acre_min_paise BIGINT NULL,
  illustrative_cost_per_acre_max_paise BIGINT NULL,
  cost_origin ENUM('not_sourced', 'illustrative_demo', 'farmer_entered') NOT NULL DEFAULT 'not_sourced',
  rule_status ENUM('verified', 'conditional', 'illustrative_demo', 'unavailable') NOT NULL DEFAULT 'unavailable',
  rule_version VARCHAR(32) NOT NULL DEFAULT '1.0',
  reviewer_status VARCHAR(120) NOT NULL DEFAULT 'Pending review',
  source_id BIGINT UNSIGNED NULL,
  limitations TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_crop_rules_lookup (season, state, district, rule_status),
  CONSTRAINT fk_crop_rule_crop FOREIGN KEY (crop_id) REFERENCES crop_catalog(id) ON DELETE CASCADE,
  CONSTRAINT fk_crop_rule_source FOREIGN KEY (source_id) REFERENCES source_registry(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crop_source_links (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  crop_rule_id BIGINT UNSIGNED NOT NULL,
  source_id BIGINT UNSIGNED NOT NULL,
  citation_note VARCHAR(300) NULL,
  CONSTRAINT fk_csl_rule FOREIGN KEY (crop_rule_id) REFERENCES crop_rules(id) ON DELETE CASCADE,
  CONSTRAINT fk_csl_source FOREIGN KEY (source_id) REFERENCES source_registry(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS farm_plans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  farm_id BIGINT UNSIGNED NOT NULL,
  plan_title VARCHAR(190) NOT NULL,
  season ENUM('Kharif', 'Rabi', 'Summer', 'Perennial') NOT NULL,
  crop_year VARCHAR(16) NOT NULL DEFAULT '2026-27',
  objective ENUM('reduce_loss', 'improve_earnings', 'conserve_water', 'maintain_plan', 'balance_risk_return') NOT NULL DEFAULT 'balance_risk_return',
  target_net_income_paise BIGINT NULL,
  budget_limit_paise BIGINT NULL,
  status ENUM('draft', 'approved', 'archived') NOT NULL DEFAULT 'draft',
  current_version_id BIGINT UNSIGNED NULL,
  data_origin ENUM('farmer_reported', 'demo_synthetic') NOT NULL DEFAULT 'farmer_reported',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_farm_plans_user (user_id, season),
  CONSTRAINT fk_plan_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_plan_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plan_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plan_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  version_number INT NOT NULL,
  status ENUM('draft', 'approved', 'superseded') NOT NULL DEFAULT 'draft',
  total_allocated_acres DECIMAL(10, 4) NOT NULL DEFAULT 0.0000,
  estimated_cost_min_paise BIGINT NULL,
  estimated_cost_max_paise BIGINT NULL,
  assumptions_json JSON NULL,
  approval_notes TEXT NULL,
  approved_at TIMESTAMP NULL DEFAULT NULL,
  created_by_origin ENUM('farmer_reported', 'demo_synthetic') NOT NULL DEFAULT 'farmer_reported',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_plan_version (plan_id, version_number),
  INDEX idx_pv_user (user_id, plan_id),
  CONSTRAINT fk_pv_plan FOREIGN KEY (plan_id) REFERENCES farm_plans(id) ON DELETE CASCADE,
  CONSTRAINT fk_pv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plan_plot_allocations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plan_version_id BIGINT UNSIGNED NOT NULL,
  plot_id BIGINT UNSIGNED NOT NULL,
  block_id BIGINT UNSIGNED NULL,
  crop_id BIGINT UNSIGNED NULL,
  custom_crop_name VARCHAR(120) NULL,
  crop_rule_id BIGINT UNSIGNED NULL,
  allocated_acres DECIMAL(10, 4) NOT NULL,
  feasibility_status ENUM('verified_feasible', 'conditional', 'illustrative_demo', 'not_validated') NOT NULL DEFAULT 'not_validated',
  explanation_text TEXT NOT NULL,
  missing_inputs_json JSON NULL,
  input_cost_paise BIGINT NULL,
  labour_cost_paise BIGINT NULL,
  irrigation_cost_paise BIGINT NULL,
  machinery_cost_paise BIGINT NULL,
  other_cost_paise BIGINT NULL,
  total_cost_paise BIGINT NULL,
  cost_origin ENUM('not_enough_data', 'farmer_entered', 'illustrative_demo') NOT NULL DEFAULT 'not_enough_data',
  expected_yield_qtl_per_acre DECIMAL(8, 2) NULL,
  expected_price_per_qtl_paise BIGINT NULL,
  sowing_window VARCHAR(160) NULL,
  harvest_window VARCHAR(160) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ppa_version (plan_version_id),
  CONSTRAINT fk_ppa_version FOREIGN KEY (plan_version_id) REFERENCES plan_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_ppa_plot FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE,
  CONSTRAINT fk_ppa_crop FOREIGN KEY (crop_id) REFERENCES crop_catalog(id) ON DELETE SET NULL,
  CONSTRAINT fk_ppa_rule FOREIGN KEY (crop_rule_id) REFERENCES crop_rules(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plan_comparisons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  farm_id BIGINT UNSIGNED NOT NULL,
  season ENUM('Kharif', 'Rabi', 'Summer', 'Perennial') NOT NULL,
  title VARCHAR(190) NOT NULL,
  compared_version_ids_json JSON NOT NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pc_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plan_approvals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plan_id BIGINT UNSIGNED NOT NULL,
  plan_version_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  decision_reason TEXT NULL,
  approved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  data_origin ENUM('farmer_reported', 'demo_synthetic') NOT NULL DEFAULT 'farmer_reported',
  CONSTRAINT fk_pa_plan FOREIGN KEY (plan_id) REFERENCES farm_plans(id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_version FOREIGN KEY (plan_version_id) REFERENCES plan_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
