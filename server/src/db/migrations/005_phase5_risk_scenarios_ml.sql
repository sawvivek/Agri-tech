-- Phase 5: Isolated What-If Scenario Runs & Chronologically Validated ML Training Runs

CREATE TABLE IF NOT EXISTS scenario_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  farm_id BIGINT UNSIGNED NOT NULL,
  baseline_plan_version_id BIGINT UNSIGNED NULL,
  preset_code VARCHAR(64) NOT NULL,
  title VARCHAR(190) NOT NULL,
  is_simulated TINYINT(1) NOT NULL DEFAULT 1,
  simulated_date VARCHAR(40) NULL,
  random_seed INT NOT NULL DEFAULT 202607,
  iterations INT NOT NULL DEFAULT 0,
  inputs_json JSON NOT NULL,
  baseline_summary_json JSON NOT NULL,
  scenario_summary_json JSON NOT NULL,
  target_achievement_json JSON NOT NULL,
  financial_loss_json JSON NOT NULL,
  model_confidence_json JSON NOT NULL,
  risk_band ENUM('Lower', 'Moderate', 'Elevated', 'Unknown') NOT NULL DEFAULT 'Unknown',
  affected_decisions_json JSON NOT NULL,
  alternatives_json JSON NOT NULL,
  model_version VARCHAR(40) NOT NULL DEFAULT '1.0-deterministic',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_scenario_user (user_id, created_at),
  CONSTRAINT fk_sr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sr_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
  CONSTRAINT fk_sr_pv FOREIGN KEY (baseline_plan_version_id) REFERENCES plan_versions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ml_training_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  cohort_type ENUM('demo_synthetic', 'live_farmer') NOT NULL,
  algorithm VARCHAR(80) NOT NULL DEFAULT 'RandomForestRegression',
  model_version VARCHAR(40) NOT NULL DEFAULT '1.0',
  sample_count INT NOT NULL DEFAULT 0,
  train_count INT NOT NULL DEFAULT 0,
  test_count INT NOT NULL DEFAULT 0,
  chronological_split_info_json JSON NOT NULL,
  metrics_json JSON NULL,
  validation_passed TINYINT(1) NOT NULL DEFAULT 0,
  fallback_reason VARCHAR(500) NULL,
  limitations TEXT NOT NULL,
  model_artifact_json LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ml_cohort (cohort_type, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
