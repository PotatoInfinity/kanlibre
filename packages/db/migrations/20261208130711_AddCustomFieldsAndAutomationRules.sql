CREATE TYPE "public"."board_custom_field_type" AS ENUM('text', 'number', 'date', 'dropdown', 'checkbox');--> statement-breakpoint
CREATE TABLE "board_custom_field" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"publicId" varchar(12) NOT NULL,
	"name" varchar(100) NOT NULL,
	"type" "board_custom_field_type" NOT NULL,
	"options" jsonb,
	"index" integer DEFAULT 0 NOT NULL,
	"position" text COLLATE "C",
	"boardId" bigint NOT NULL,
	"createdBy" uuid,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp,
	"deletedAt" timestamp,
	"deletedBy" uuid,
	CONSTRAINT "board_custom_field_publicId_unique" UNIQUE("publicId")
);
--> statement-breakpoint
ALTER TABLE "board_custom_field" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "card_custom_field_value" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"publicId" varchar(12) NOT NULL,
	"fieldId" bigint NOT NULL,
	"cardId" bigint NOT NULL,
	"valueText" text,
	"valueNumber" real,
	"valueDate" timestamp,
	"valueBool" boolean,
	"valueOption" varchar(100),
	CONSTRAINT "card_custom_field_value_publicId_unique" UNIQUE("publicId")
);
--> statement-breakpoint
ALTER TABLE "card_custom_field_value" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "board_rule" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"publicId" varchar(12) NOT NULL,
	"boardId" bigint NOT NULL,
	"name" varchar(100) NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"trigger" varchar(32) NOT NULL,
	"conditions" jsonb,
	"actions" jsonb NOT NULL,
	"createdBy" uuid,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp,
	CONSTRAINT "board_rule_publicId_unique" UNIQUE("publicId")
);
--> statement-breakpoint
ALTER TABLE "board_rule" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "board_custom_field" ADD CONSTRAINT "board_custom_field_boardId_board_id_fk" FOREIGN KEY ("boardId") REFERENCES "public"."board"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_custom_field" ADD CONSTRAINT "board_custom_field_createdBy_user_id_fk" FOREIGN KEY ("createdBy") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_custom_field" ADD CONSTRAINT "board_custom_field_deletedBy_user_id_fk" FOREIGN KEY ("deletedBy") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_custom_field_value" ADD CONSTRAINT "card_custom_field_value_fieldId_board_custom_field_id_fk" FOREIGN KEY ("fieldId") REFERENCES "public"."board_custom_field"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_custom_field_value" ADD CONSTRAINT "card_custom_field_value_cardId_card_id_fk" FOREIGN KEY ("cardId") REFERENCES "public"."card"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_rule" ADD CONSTRAINT "board_rule_boardId_board_id_fk" FOREIGN KEY ("boardId") REFERENCES "public"."board"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_rule" ADD CONSTRAINT "board_rule_createdBy_user_id_fk" FOREIGN KEY ("createdBy") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "board_custom_field_board_index_idx" ON "board_custom_field" USING btree ("boardId","index");--> statement-breakpoint
CREATE INDEX "board_custom_field_board_position_idx" ON "board_custom_field" USING btree ("boardId","position") WHERE "board_custom_field"."deletedAt" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "card_custom_field_value_field_card_idx" ON "card_custom_field_value" USING btree ("fieldId","cardId");--> statement-breakpoint
CREATE INDEX "card_custom_field_value_card_idx" ON "card_custom_field_value" USING btree ("cardId");--> statement-breakpoint
CREATE INDEX "board_rule_board_trigger_idx" ON "board_rule" USING btree ("boardId","trigger");