import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";

import type { dbClient } from "@kan/db/client";
import {
  boardCustomFields,
  boards,
  cards,
  cardCustomFieldValues,
} from "@kan/db/schema";
import type { CustomFieldOption } from "@kan/db/schema";
import { generateUID } from "@kan/shared/utils";

import type { Slot } from "./position";
import { neighbours } from "./position";

const fieldSiblings = (boardId: number) => ({
  table: boardCustomFields,
  id: boardCustomFields.id,
  position: boardCustomFields.position,
  where: and(
    eq(boardCustomFields.boardId, boardId),
    isNull(boardCustomFields.deletedAt),
  ),
  parent: { table: boards, id: boards.id, value: boardId },
});

export const create = async (
  db: dbClient,
  fieldInput: {
    boardId: number;
    name: string;
    type: "text" | "number" | "date" | "dropdown" | "checkbox";
    options?: CustomFieldOption[] | null;
    createdBy: string;
  },
) => {
  return db.transaction(async (tx) => {
    const [result] = await tx
      .insert(boardCustomFields)
      .values({
        publicId: generateUID(),
        name: fieldInput.name,
        type: fieldInput.type,
        options: fieldInput.options ?? null,
        boardId: fieldInput.boardId,
        createdBy: fieldInput.createdBy,
        position: generateKeyBetween(
          ...(await neighbours(tx, fieldSiblings(fieldInput.boardId))),
        ),
      })
      .returning({
        id: boardCustomFields.id,
        publicId: boardCustomFields.publicId,
        name: boardCustomFields.name,
        type: boardCustomFields.type,
        options: boardCustomFields.options,
      });

    return result;
  });
};

export const listByBoardId = (db: dbClient, boardId: number) =>
  db.query.boardCustomFields.findMany({
    columns: {
      publicId: true,
      name: true,
      type: true,
      options: true,
    },
    where: and(
      eq(boardCustomFields.boardId, boardId),
      isNull(boardCustomFields.deletedAt),
    ),
    orderBy: [asc(boardCustomFields.position), asc(boardCustomFields.id)],
  });

export const getFieldByPublicId = async (
  db: dbClient,
  fieldPublicId: string,
) => {
  const field = await db.query.boardCustomFields.findFirst({
    where: and(
      eq(boardCustomFields.publicId, fieldPublicId),
      isNull(boardCustomFields.deletedAt),
    ),
    with: {
      board: {
        columns: {
          id: true,
          publicId: true,
          workspaceId: true,
          visibility: true,
          type: true,
          deletedAt: true,
        },
        with: { workspace: true },
      },
    },
  });

  return field?.board.deletedAt ? undefined : field;
};

export const updateFieldById = async (
  db: dbClient,
  args: {
    id: number;
    name?: string;
    options?: CustomFieldOption[] | null;
  },
) => {
  const [result] = await db
    .update(boardCustomFields)
    .set({
      ...(args.name !== undefined ? { name: args.name } : {}),
      ...(args.options !== undefined ? { options: args.options } : {}),
      updatedAt: new Date(),
    })
    .where(eq(boardCustomFields.id, args.id))
    .returning({
      publicId: boardCustomFields.publicId,
      name: boardCustomFields.name,
      type: boardCustomFields.type,
      options: boardCustomFields.options,
    });

  return result;
};

export const softDeleteFieldById = async (
  db: dbClient,
  args: { id: number; deletedAt: Date; deletedBy: string },
) => {
  const [result] = await db
    .update(boardCustomFields)
    .set({ deletedAt: args.deletedAt, deletedBy: args.deletedBy })
    .where(eq(boardCustomFields.id, args.id))
    .returning({ id: boardCustomFields.id });

  return result;
};

export const reorderField = async (
  db: dbClient,
  args: { fieldId: number; boardId: number; slot: Slot },
) => {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(boardCustomFields)
      .set({
        position: generateKeyBetween(
          ...(await neighbours(
            tx,
            fieldSiblings(args.boardId),
            args.slot,
            args.fieldId,
          )),
        ),
      })
      .where(eq(boardCustomFields.id, args.fieldId))
      .returning({
        publicId: boardCustomFields.publicId,
        name: boardCustomFields.name,
        type: boardCustomFields.type,
        options: boardCustomFields.options,
      });

    if (!updated)
      throw new Error(
        `Failed to update custom field with ID ${args.fieldId}`,
      );

    return updated;
  });
};

export const getValuesByCardIds = (db: dbClient, cardIds: number[]) => {
  if (cardIds.length === 0) return Promise.resolve([]);
  return db.query.cardCustomFieldValues.findMany({
    columns: {
      publicId: true,
      valueText: true,
      valueNumber: true,
      valueDate: true,
      valueBool: true,
      valueOption: true,
    },
    where: inArray(cardCustomFieldValues.cardId, cardIds),
    with: {
      field: {
        columns: { id: true, publicId: true },
      },
      card: {
        columns: { id: true, publicId: true },
      },
    },
  });
};

export const getValueByFieldAndCard = (db: dbClient, fieldId: number, cardId: number) =>
  db.query.cardCustomFieldValues.findFirst({
    where: and(
      eq(cardCustomFieldValues.fieldId, fieldId),
      eq(cardCustomFieldValues.cardId, cardId),
    ),
  });

/** Enforced in code: find the (fieldId, cardId) row, then update or create. */
export const upsertValue = async (
  db: dbClient,
  valueInput: {
    fieldId: number;
    cardId: number;
    valueText?: string | null;
    valueNumber?: number | null;
    valueDate?: Date | null;
    valueBool?: boolean | null;
    valueOption?: string | null;
  },
) => {
  const existing = await db.query.cardCustomFieldValues.findFirst({
    where: and(
      eq(cardCustomFieldValues.fieldId, valueInput.fieldId),
      eq(cardCustomFieldValues.cardId, valueInput.cardId),
    ),
  });

  const patch = {
    valueText: valueInput.valueText ?? null,
    valueNumber: valueInput.valueNumber ?? null,
    valueDate: valueInput.valueDate ?? null,
    valueBool: valueInput.valueBool ?? null,
    valueOption: valueInput.valueOption ?? null,
  };

  if (existing) {
    const [updated] = await db
      .update(cardCustomFieldValues)
      .set(patch)
      .where(eq(cardCustomFieldValues.id, existing.id))
      .returning({
        publicId: cardCustomFieldValues.publicId,
        valueText: cardCustomFieldValues.valueText,
        valueNumber: cardCustomFieldValues.valueNumber,
        valueDate: cardCustomFieldValues.valueDate,
        valueBool: cardCustomFieldValues.valueBool,
        valueOption: cardCustomFieldValues.valueOption,
      });
    return updated;
  }

  const [created] = await db
    .insert(cardCustomFieldValues)
    .values({
      publicId: generateUID(),
      fieldId: valueInput.fieldId,
      cardId: valueInput.cardId,
      ...patch,
    })
    .returning({
      publicId: cardCustomFieldValues.publicId,
      valueText: cardCustomFieldValues.valueText,
      valueNumber: cardCustomFieldValues.valueNumber,
      valueDate: cardCustomFieldValues.valueDate,
      valueBool: cardCustomFieldValues.valueBool,
      valueOption: cardCustomFieldValues.valueOption,
    });
  return created;
};

export const deleteValue = async (
  db: dbClient,
  args: { fieldId: number; cardId: number },
) => {
  const [result] = await db
    .delete(cardCustomFieldValues)
    .where(
      and(
        eq(cardCustomFieldValues.fieldId, args.fieldId),
        eq(cardCustomFieldValues.cardId, args.cardId),
      ),
    )
    .returning({ id: cardCustomFieldValues.id });

  return result;
};

export const deleteValuesByFieldId = async (
  db: dbClient,
  fieldId: number,
) => {
  const result = await db
    .delete(cardCustomFieldValues)
    .where(eq(cardCustomFieldValues.fieldId, fieldId))
    .returning({ id: cardCustomFieldValues.id });

  return result;
};

export const getBoardContextByCardPublicId = async (
  db: dbClient,
  cardPublicId: string,
) => {
  const result = await db.query.cards.findFirst({
    columns: { id: true },
    where: and(eq(cards.publicId, cardPublicId), isNull(cards.deletedAt)),
    with: {
      list: {
        columns: { boardId: true },
        with: {
          board: {
            columns: {
              id: true,
              publicId: true,
              workspaceId: true,
              visibility: true,
              type: true,
              deletedAt: true,
            },
            with: { workspace: true },
          },
        },
      },
    },
  });

  if (!result || result.list.board.deletedAt) return undefined;
  return result;
};
