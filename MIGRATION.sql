-- ============================================================
-- MIGRATION: Run this SQL on your health_management_db
-- before starting the updated application
-- ============================================================

-- 1. Add payment_status column to prescription table
ALTER TABLE `prescription`
ADD COLUMN IF NOT EXISTS `payment_status` ENUM('PAID','UNPAID') NOT NULL DEFAULT 'UNPAID';

-- 2. Set existing prescriptions to UNPAID by default
UPDATE `prescription` SET `payment_status` = 'UNPAID' WHERE `payment_status` IS NULL;

-- ============================================================
-- NOTE: The health_alert and doctor.is_available columns
-- already exist in your DB (from Dump20260403.sql), so
-- no changes needed there.
-- ============================================================

-- Optional: Hash passwords using Node.js bcryptjs
-- The app is backward-compatible with plain-text passwords.
-- To hash: run `node scripts/hashPasswords.js` after setup.
