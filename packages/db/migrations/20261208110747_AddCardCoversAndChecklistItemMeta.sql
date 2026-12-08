ALTER TABLE "card" ADD COLUMN "coverColor" varchar(7);--> statement-breakpoint
ALTER TABLE "card" ADD COLUMN "coverAttachmentPublicId" varchar(12);--> statement-breakpoint
ALTER TABLE "card_checklist_item" ADD COLUMN "dueDate" timestamp;--> statement-breakpoint
ALTER TABLE "card_checklist_item" ADD COLUMN "assignedMemberPublicId" varchar(12);