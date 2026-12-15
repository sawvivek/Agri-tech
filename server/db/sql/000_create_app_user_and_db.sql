-- Run this script once using your MySQL root account (MySQL Shell, Workbench, or mysql CLI)
-- Replace 'KrushiLocal@2027!' with your chosen local app password, then put that same password in server/.env (MYSQL_PASSWORD).
-- Do NOT paste your MySQL root password into chat or commit server/.env to Git.

CREATE DATABASE IF NOT EXISTS krushi_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'krushi_app'@'localhost'
  IDENTIFIED BY 'KrushiLocal@2027!';

CREATE USER IF NOT EXISTS 'krushi_app'@'127.0.0.1'
  IDENTIFIED BY 'KrushiLocal@2027!';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON krushi_db.* TO 'krushi_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON krushi_db.* TO 'krushi_app'@'127.0.0.1';

FLUSH PRIVILEGES;
