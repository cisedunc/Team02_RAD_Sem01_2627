-- =====================================================================
-- SaigonBite Online Food Delivery Hub Platform (OFDH) - Team 02
-- 01_create_database.sql  (report section 4.3.4 i)
-- Author: 522K0041 (Vương Đức Anh). AI-assisted draft (Claude, 2026-11-28),
-- reviewed and adapted by 522K0041; logged in the AI Usage Log.
-- Target: MySQL 8.0.16+ or MariaDB 10.5+
-- =====================================================================

DROP DATABASE IF EXISTS saigonbite;

CREATE DATABASE saigonbite
  CHARACTER SET utf8mb4          -- Vietnamese names and menus, plus English for tourists
  COLLATE utf8mb4_unicode_ci;

USE saigonbite;
