CREATE TABLE `recovery_campaigns` (
	`id` text PRIMARY KEY NOT NULL,
	`grokbot_id` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`filters_json` text,
	`first_message_template` text,
	`merge_policy` text DEFAULT 'merge' NOT NULL,
	`exclusive_inbound` integer DEFAULT 1 NOT NULL,
	`scan_status` text,
	`scan_error` text,
	`last_scan_at` text,
	`preview_json` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`activated_at` text,
	FOREIGN KEY (`grokbot_id`) REFERENCES `grokbots`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `recovery_campaigns_bot_status_idx` ON `recovery_campaigns` (`grokbot_id`,`status`);

CREATE TABLE `recovery_cohort_members` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`grokbot_id` text NOT NULL,
	`conversation_id` text NOT NULL,
	`contact_id` integer,
	`conv_status` text NOT NULL,
	`inbox_id` integer,
	`signals_json` text,
	`proactive_status` text DEFAULT 'pending' NOT NULL,
	`proactive_at` text,
	`member_status` text DEFAULT 'active' NOT NULL,
	`enrolled_at` text NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `recovery_campaigns`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`grokbot_id`) REFERENCES `grokbots`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `recovery_cohort_campaign_conv_uniq` ON `recovery_cohort_members` (`campaign_id`,`conversation_id`);
CREATE INDEX `recovery_cohort_bot_conv_idx` ON `recovery_cohort_members` (`grokbot_id`,`conversation_id`,`member_status`);
CREATE INDEX `recovery_cohort_bot_contact_idx` ON `recovery_cohort_members` (`grokbot_id`,`contact_id`,`member_status`);