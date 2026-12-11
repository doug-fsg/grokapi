ALTER TABLE `operators` ADD COLUMN `role` text NOT NULL DEFAULT 'super_admin';
ALTER TABLE `grokbots` ADD COLUMN `hidden_from_operators` integer NOT NULL DEFAULT 0;