CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`patient` text NOT NULL,
	`phone` text NOT NULL,
	`medication` text NOT NULL,
	`preparation` text NOT NULL,
	`created` integer NOT NULL,
	`rep` text,
	FOREIGN KEY (`rep`) REFERENCES `reps`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `reps` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`company` text NOT NULL,
	`phone` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
