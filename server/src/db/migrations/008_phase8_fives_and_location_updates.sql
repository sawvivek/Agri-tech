-- Phase 8 Revision: Farm/Plot Location Resolution Precision, OGD Market Preference & F.I.V.E.S. Simulation Persistence

ALTER TABLE farmer_profiles
  ADD COLUMN pin_code VARCHAR(12) NULL AFTER village,
  ADD COLUMN preferred_market VARCHAR(160) NULL AFTER primary_objective;

ALTER TABLE farms
  ADD COLUMN pin_code VARCHAR(12) NULL AFTER village,
  ADD COLUMN location_confirmed TINYINT(1) NOT NULL DEFAULT 0 AFTER location_origin;

ALTER TABLE plots
  ADD COLUMN district VARCHAR(120) NULL AFTER village_location,
  ADD COLUMN taluka VARCHAR(120) NULL AFTER district,
  ADD COLUMN pin_code VARCHAR(12) NULL AFTER taluka,
  ADD COLUMN latitude DECIMAL(10, 7) NULL AFTER pin_code,
  ADD COLUMN longitude DECIMAL(10, 7) NULL AFTER latitude,
  ADD COLUMN location_confirmed TINYINT(1) NOT NULL DEFAULT 0 AFTER longitude;

ALTER TABLE weather_records
  ADD COLUMN location_coverage VARCHAR(200) NULL AFTER taluka;

CREATE TABLE IF NOT EXISTS simulation_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  farm_id BIGINT UNSIGNED NULL,
  base_plan_version_id BIGINT UNSIGNED NULL,
  title VARCHAR(190) NOT NULL,
  mode ENUM('seeded_demo', 'my_farm', 'live_input', 'temporary_test') NOT NULL DEFAULT 'seeded_demo',
  status ENUM('draft', 'running', 'paused', 'completed') NOT NULL DEFAULT 'paused',
  virtual_start_date DATE NOT NULL,
  virtual_current_date DATE NOT NULL,
  virtual_end_date DATE NOT NULL,
  current_day_index INT NOT NULL DEFAULT 0,
  total_days INT NOT NULL DEFAULT 120,
  step_mode ENUM('daily', 'weekly') NOT NULL DEFAULT 'daily',
  speed_multiplier TINYINT UNSIGNED NOT NULL DEFAULT 1,
  random_seed INT NOT NULL DEFAULT 202607,
  engine_version VARCHAR(40) NOT NULL DEFAULT 'fives-1.0-daily',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_fives_sess_user (user_id, created_at),
  CONSTRAINT fk_fives_sess_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_sess_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE SET NULL,
  CONSTRAINT fk_fives_sess_pv FOREIGN KEY (base_plan_version_id) REFERENCES plan_versions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS simulation_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  version_number INT NOT NULL DEFAULT 1,
  parent_version_id BIGINT UNSIGNED NULL,
  branch_from_day_index INT NOT NULL DEFAULT 0,
  branch_virtual_date DATE NOT NULL,
  label VARCHAR(160) NOT NULL,
  input_snapshot_json JSON NOT NULL,
  provenance_json JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fives_ver_sess (session_id, version_number),
  CONSTRAINT fk_fives_ver_sess FOREIGN KEY (session_id) REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_ver_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS simulation_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  version_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  virtual_day_index INT NOT NULL DEFAULT 0,
  virtual_date DATE NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  changed_values_json JSON NOT NULL,
  before_json JSON NULL,
  after_json JSON NULL,
  data_origin ENUM('simulated', 'demo_synthetic', 'live_input', 'forecast_input', 'farmer_reported', 'estimated', 'unvalidated_experiment') NOT NULL DEFAULT 'simulated',
  user_confirmed TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fives_ev_ver (session_id, version_id, virtual_day_index),
  CONSTRAINT fk_fives_ev_sess FOREIGN KEY (session_id) REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_ev_ver FOREIGN KEY (version_id) REFERENCES simulation_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_ev_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS simulation_snapshots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  version_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  day_index INT NOT NULL,
  virtual_date DATE NOT NULL,
  state_json JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fives_snap_ver_day (version_id, day_index),
  INDEX idx_fives_snap_sess (session_id, version_id, day_index),
  CONSTRAINT fk_fives_snap_sess FOREIGN KEY (session_id) REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_snap_ver FOREIGN KEY (version_id) REFERENCES simulation_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_snap_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS simulation_results (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  version_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  risk_band ENUM('Lower', 'Moderate', 'Elevated', 'Unknown') NOT NULL DEFAULT 'Unknown',
  baseline_comparison_json JSON NOT NULL,
  three_measures_json JSON NOT NULL,
  water_balance_summary_json JSON NOT NULL,
  cost_revenue_summary_json JSON NOT NULL,
  limitations_text TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fives_res_ver (session_id, version_id),
  CONSTRAINT fk_fives_res_sess FOREIGN KEY (session_id) REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_res_ver FOREIGN KEY (version_id) REFERENCES simulation_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_fives_res_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
