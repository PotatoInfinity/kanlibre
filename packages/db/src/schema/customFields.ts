import { relations, sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { boards } from "./boards";
import { cards } from "./cards";
import { positionKey } from "./position";
import { users } from "./users";

export const customFieldTypes = [
  "text",
  "number",
  "date",
  "dropdown",
  "checkbox",
] as const;
export type CustomFieldType = (typeof customFieldTypes)[number];
export const customFieldTypeEnum = pgEnum(
  "board_custom_field_type",
  customFieldTypes,
);

export interface CustomFieldOption {
  name: string;
  colourCode: string | null;
}

export const boardCustomFields = pgTable(
  "board_custom_field",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    publicId: varchar("publicId", { length: 12 }).notNull().unique(),
    name: varchar("name", { length: 100 }).notNull(),
    type: customFieldTypeEnum("type").notNull(),
    options: jsonb("options").$type<CustomFieldOption[] | null>(),
    index: integer("index").notNull().default(0),
    position: positionKey("position"),
    boardId: bigint("boardId", { mode: "number" })
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    createdBy: uuid("createdBy").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt"),
    deletedAt: timestamp("deletedAt"),
    deletedBy: uuid("deletedBy").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("board_custom_field_board_index_idx").on(table.boardId, table.index),
    index("board_custom_field_board_position_idx")
      .on(table.boardId, table.position)
      .where(sql`${table.deletedAt} is null`),
  ],
).enableRLS();

export const boardCustomFieldsRelations = relations(
  boardCustomFields,
  ({ one, many }) => ({
    board: one(boards, {
      fields: [boardCustomFields.boardId],
      references: [boards.id],
      relationName: "boardCustomFieldsBoard",
    }),
    createdBy: one(users, {
      fields: [boardCustomFields.createdBy],
      references: [users.id],
      relationName: "boardCustomFieldsCreatedByUser",
    }),
    deletedBy: one(users, {
      fields: [boardCustomFields.deletedBy],
      references: [users.id],
      relationName: "boardCustomFieldsDeletedByUser",
    }),
    values: many(cardCustomFieldValues),
  }),
);

export const cardCustomFieldValues = pgTable(
  "card_custom_field_value",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    publicId: varchar("publicId", { length: 12 }).notNull().unique(),
    fieldId: bigint("fieldId", { mode: "number" })
      .notNull()
      .references(() => boardCustomFields.id, { onDelete: "cascade" }),
    cardId: bigint("cardId", { mode: "number" })
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    valueText: text("valueText"),
    valueNumber: real("valueNumber"),
    valueDate: timestamp("valueDate"),
    valueBool: boolean("valueBool"),
    valueOption: varchar("valueOption", { length: 100 }),
  },
  (table) => [
    uniqueIndex("card_custom_field_value_field_card_idx").on(
      table.fieldId,
      table.cardId,
    ),
    index("card_custom_field_value_card_idx").on(table.cardId),
  ],
).enableRLS();

export const cardCustomFieldValuesRelations = relations(
  cardCustomFieldValues,
  ({ one }) => ({
    field: one(boardCustomFields, {
      fields: [cardCustomFieldValues.fieldId],
      references: [boardCustomFields.id],
      relationName: "cardCustomFieldValuesField",
    }),
    card: one(cards, {
      fields: [cardCustomFieldValues.cardId],
      references: [cards.id],
      relationName: "cardCustomFieldValuesCard",
    }),
  }),
);
