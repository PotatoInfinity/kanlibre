import { relations } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  index,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { boards } from "./boards";
import { users } from "./users";

export const ruleTriggers = [
  "card_created",
  "card_moved",
  "due_date_set",
  "checklist_completed",
] as const;
export type RuleTrigger = (typeof ruleTriggers)[number];

export interface RuleConditions {
  labelPublicId?: string;
  memberPublicId?: string;
  fromListPublicId?: string;
  toListPublicId?: string;
}

export type RuleAction =
  | { type: "move_to_list"; listPublicId: string }
  | { type: "add_label"; labelPublicId: string }
  | { type: "remove_label"; labelPublicId: string }
  | { type: "assign_member"; memberPublicId: string }
  | { type: "set_due_date"; daysFromNow: number }
  | { type: "archive_card" }
  | { type: "complete_checklists" };

export const boardRules = pgTable(
  "board_rule",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    publicId: varchar("publicId", { length: 12 }).notNull().unique(),
    boardId: bigint("boardId", { mode: "number" })
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    enabled: boolean("enabled").notNull().default(true),
    trigger: varchar("trigger", { length: 32 }).notNull().$type<RuleTrigger>(),
    conditions: jsonb("conditions").$type<RuleConditions | null>(),
    actions: jsonb("actions").notNull().$type<RuleAction[]>(),
    createdBy: uuid("createdBy").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt"),
  },
  (table) => [
    index("board_rule_board_trigger_idx").on(table.boardId, table.trigger),
  ],
).enableRLS();

export const boardRulesRelations = relations(boardRules, ({ one }) => ({
  board: one(boards, {
    fields: [boardRules.boardId],
    references: [boards.id],
    relationName: "boardRulesBoard",
  }),
  createdBy: one(users, {
    fields: [boardRules.createdBy],
    references: [users.id],
    relationName: "boardRulesCreatedByUser",
  }),
}));
