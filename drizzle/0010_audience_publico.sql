ALTER TABLE `recovery_campaigns` ADD `name` text;
ALTER TABLE `recovery_campaigns` ADD `relay_mode` text DEFAULT 'exclusive' NOT NULL;