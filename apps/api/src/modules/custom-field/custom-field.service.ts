import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";

import * as boardRepo from "@kan/db/repository/board.repo";
import * as cardRepo from "@kan/db/repository/card.repo";
import * as customFieldRepo from "@kan/db/repository/customField.repo";
import type { CustomFieldOption } from "@kan/db/schema";
import {
  assertBoardAccess,
  assertPermission,
} from "@kan/server/utils/permissions";

import { assertFound } from "../../common/assert-found.util.js";
import { publishBoardChange } from "../../common/realtime.js";
import { resolveSlot } from "../../common/resolve-slot.util.js";
import { db } from "../../common/session.util.js";

interface FieldRow {
  publicId: string;
  name: string;
  type: "text" | "number" | "date" | "dropdown" | "checkbox";
  options: CustomFieldOption[] | null;
}

const toFieldResponse = (field: FieldRow, index: number) => ({
  publicId: field.publicId,
  name: field.name,
  type: field.type,
  options: field.options,
  index,
});

const toValueResponse = (
  fieldPublicId: string,
  value: {
    valueText: string | null;
    valueNumber: number | null;
    valueDate: Date | null;
    valueBool: boolean | null;
    valueOption: string | null;
  },
) => ({
  fieldPublicId,
  valueText: value.valueText,
  valueNumber: value.valueNumber,
  valueDate: value.valueDate?.toISOString() ?? null,
  valueBool: value.valueBool,
  valueOption: value.valueOption,
});

const assertOptionsForType = (
  type: string,
  options: CustomFieldOption[] | null | undefined,
) => {
  if (type === "dropdown") {
    if (!options || options.length === 0)
      throw new BadRequestException("Dropdown fields require at least one option");
    const names = options.map((option) => option.name.trim());
    if (names.some((name) => name.length === 0))
      throw new BadRequestException("Dropdown option names must not be empty");
    if (new Set(names).size !== names.length)
      throw new BadRequestException("Dropdown option names must be unique");
  } else if (options && options.length > 0) {
    throw new BadRequestException(`Only dropdown fields can have options`);
  }
};

@Injectable()
export class CustomFieldService {
  async listBoardFields(input: { boardPublicId: string; userId: string }) {
    const board = await assertFound(
      boardRepo.getWorkspaceAndBoardIdByBoardPublicId(db, input.boardPublicId),
      `Board with public ID ${input.boardPublicId} not found`,
    );
    if (board.deletedAt)
      throw new BadRequestException(
        `Board with public ID ${input.boardPublicId} not found`,
      );

    await assertPermission(db, input.userId, board.workspaceId, "card:view");
    await assertBoardAccess(db, input.userId, {
      id: board.id,
      workspaceId: board.workspaceId,
      type: board.type,
    });

    const fields = await customFieldRepo.listByBoardId(db, board.id);
    return {
      fields: fields.map((field, index) =>
        toFieldResponse(field, index),
      ),
    };
  }

  async createBoardField(input: {
    boardPublicId: string;
    name: string;
    type: "text" | "number" | "date" | "dropdown" | "checkbox";
    options?: CustomFieldOption[];
    index?: number;
    afterFieldPublicId?: string;
    beforeFieldPublicId?: string;
    userId: string;
  }) {
    const board = await assertFound(
      boardRepo.getWorkspaceAndBoardIdByBoardPublicId(db, input.boardPublicId),
      `Board with public ID ${input.boardPublicId} not found`,
    );
    if (board.deletedAt)
      throw new BadRequestException(
        `Board with public ID ${input.boardPublicId} not found`,
      );

    await assertPermission(db, input.userId, board.workspaceId, "board:edit");
    await assertBoardAccess(db, input.userId, {
      id: board.id,
      workspaceId: board.workspaceId,
      type: board.type,
    });

    assertOptionsForType(input.type, input.options);

    const slot = await resolveSlot(
      {
        index: input.index,
        after: input.afterFieldPublicId,
        before: input.beforeFieldPublicId,
      },
      {
        after: "afterFieldPublicId",
        before: "beforeFieldPublicId",
        sibling: "field on the same board",
      },
      async (publicId) => {
        const anchor = await customFieldRepo.getFieldByPublicId(db, publicId);
        return anchor?.boardId === board.id ? anchor.id : undefined;
      },
    );

    const created = await customFieldRepo.create(db, {
      boardId: board.id,
      name: input.name,
      type: input.type,
      options: input.options ?? null,
      createdBy: input.userId,
    });

    if (!created?.id)
      throw new InternalServerErrorException("Failed to create custom field");

    if (slot) {
      await customFieldRepo.reorderField(db, {
        fieldId: created.id,
        boardId: board.id,
        slot,
      });
    }

    publishBoardChange(board.id);

    const fields = await customFieldRepo.listByBoardId(db, board.id);
    const index = fields.findIndex(
      (field) => field.publicId === created.publicId,
    );
    return toFieldResponse(created, index);
  }

  async updateField(input: {
    fieldPublicId: string;
    name?: string;
    options?: CustomFieldOption[] | null;
    index?: number;
    afterFieldPublicId?: string;
    beforeFieldPublicId?: string;
    userId: string;
  }) {
    const field = await assertFound(
      customFieldRepo.getFieldByPublicId(db, input.fieldPublicId),
      `Custom field with public ID ${input.fieldPublicId} not found`,
    );

    await assertPermission(
      db,
      input.userId,
      field.board.workspaceId,
      "board:edit",
    );
    await assertBoardAccess(db, input.userId, {
      id: field.board.id,
      workspaceId: field.board.workspaceId,
      type: field.board.type,
    });

    if (input.options !== undefined)
      assertOptionsForType(field.type, input.options);

    const slot = await resolveSlot(
      {
        index: input.index,
        after: input.afterFieldPublicId,
        before: input.beforeFieldPublicId,
      },
      {
        after: "afterFieldPublicId",
        before: "beforeFieldPublicId",
        sibling: "field on the same board",
      },
      async (publicId) => {
        const anchor = await customFieldRepo.getFieldByPublicId(db, publicId);
        return anchor?.boardId === field.boardId && anchor.id !== field.id
          ? anchor.id
          : undefined;
      },
    );

    let updated: FieldRow | undefined;
    if (input.name !== undefined || input.options !== undefined) {
      updated = await customFieldRepo.updateFieldById(db, {
        id: field.id,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.options !== undefined ? { options: input.options } : {}),
      });
    }

    if (slot) {
      const reordered = await customFieldRepo.reorderField(db, {
        fieldId: field.id,
        boardId: field.boardId,
        slot,
      });
      updated = {
        publicId: reordered.publicId,
        name: updated?.name ?? reordered.name,
        type: reordered.type,
        options: updated?.options ?? reordered.options,
      };
    }

    if (!updated)
      throw new InternalServerErrorException("Failed to update custom field");

    publishBoardChange(field.board.id);

    const fields = await customFieldRepo.listByBoardId(db, field.boardId);
    const index = fields.findIndex((item) => item.publicId === field.publicId);
    return toFieldResponse(updated, index);
  }

  async deleteField(input: { fieldPublicId: string; userId: string }) {
    const field = await assertFound(
      customFieldRepo.getFieldByPublicId(db, input.fieldPublicId),
      `Custom field with public ID ${input.fieldPublicId} not found`,
    );

    await assertPermission(
      db,
      input.userId,
      field.board.workspaceId,
      "board:edit",
    );
    await assertBoardAccess(db, input.userId, {
      id: field.board.id,
      workspaceId: field.board.workspaceId,
      type: field.board.type,
    });

    // Values are hard-deleted with the field; the cascade covers hard deletes.
    await customFieldRepo.deleteValuesByFieldId(db, field.id);

    const deleted = await customFieldRepo.softDeleteFieldById(db, {
      id: field.id,
      deletedAt: new Date(),
      deletedBy: input.userId,
    });

    if (!deleted)
      throw new InternalServerErrorException("Failed to delete custom field");

    publishBoardChange(field.board.id);

    return { success: true };
  }

  async getCardCustomFields(input: { cardPublicId: string; userId: string }) {
    const card = await assertFound(
      customFieldRepo.getBoardContextByCardPublicId(db, input.cardPublicId),
      `Card with public ID ${input.cardPublicId} not found`,
    );

    await assertPermission(
      db,
      input.userId,
      card.list.board.workspaceId,
      "card:view",
    );
    await assertBoardAccess(db, input.userId, {
      id: card.list.board.id,
      workspaceId: card.list.board.workspaceId,
      type: card.list.board.type,
    });

    const fields = await customFieldRepo.listByBoardId(db, card.list.board.id);
    const values = await customFieldRepo.getValuesByCardIds(db, [card.id]);

    const byFieldPublicId = new Map(
      values.map((value) => [value.field.publicId, value]),
    );

    return {
      fields: fields.map((field, index) =>
        toFieldResponse(field, index),
      ),
      values: fields.flatMap((field) => {
        const value = byFieldPublicId.get(field.publicId);
        if (!value) return [];
        return [
          toValueResponse(field.publicId, {
            valueText: value.valueText,
            valueNumber: value.valueNumber,
            valueDate: value.valueDate,
            valueBool: value.valueBool,
            valueOption: value.valueOption,
          }),
        ];
      }),
    };
  }

  async setCardValue(input: {
    cardPublicId: string;
    fieldPublicId: string;
    valueText?: string | null;
    valueNumber?: number | null;
    valueDate?: Date | null;
    valueBool?: boolean | null;
    valueOption?: string | null;
    userId: string;
  }) {
    const card = await assertFound(
      cardRepo.getWorkspaceAndCardIdByCardPublicId(db, input.cardPublicId),
      `Card with public ID ${input.cardPublicId} not found`,
    );

    await assertPermission(db, input.userId, card.workspaceId, "card:edit");
    await assertBoardAccess(db, input.userId, {
      id: card.boardId,
      workspaceId: card.workspaceId,
      type: card.boardType,
    });

    const field = await assertFound(
      customFieldRepo.getFieldByPublicId(db, input.fieldPublicId),
      `Custom field with public ID ${input.fieldPublicId} not found`,
    );
    if (field.boardId !== card.boardId)
      throw new BadRequestException(
        "Custom field does not belong to this card's board",
      );

    const patch = this.assertValueMatchesType(field, {
      valueText: input.valueText,
      valueNumber: input.valueNumber,
      valueDate: input.valueDate,
      valueBool: input.valueBool,
      valueOption: input.valueOption,
    });

    const saved = await customFieldRepo.upsertValue(db, {
      fieldId: field.id,
      cardId: card.id,
      ...patch,
    });

    if (!saved)
      throw new InternalServerErrorException(
        "Failed to set custom field value",
      );

    publishBoardChange(card.boardId, input.cardPublicId);

    return toValueResponse(field.publicId, {
      valueText: saved.valueText,
      valueNumber: saved.valueNumber,
      valueDate: saved.valueDate,
      valueBool: saved.valueBool,
      valueOption: saved.valueOption,
    });
  }

  async unsetCardValue(input: {
    cardPublicId: string;
    fieldPublicId: string;
    userId: string;
  }) {
    const card = await assertFound(
      cardRepo.getWorkspaceAndCardIdByCardPublicId(db, input.cardPublicId),
      `Card with public ID ${input.cardPublicId} not found`,
    );

    await assertPermission(db, input.userId, card.workspaceId, "card:edit");
    await assertBoardAccess(db, input.userId, {
      id: card.boardId,
      workspaceId: card.workspaceId,
      type: card.boardType,
    });

    const field = await assertFound(
      customFieldRepo.getFieldByPublicId(db, input.fieldPublicId),
      `Custom field with public ID ${input.fieldPublicId} not found`,
    );
    if (field.boardId !== card.boardId)
      throw new BadRequestException(
        "Custom field does not belong to this card's board",
      );

    await customFieldRepo.deleteValue(db, {
      fieldId: field.id,
      cardId: card.id,
    });

    publishBoardChange(card.boardId, input.cardPublicId);

    return { success: true };
  }

  private assertValueMatchesType(
    field: {
      publicId: string;
      type: string;
      options: CustomFieldOption[] | null;
    },
    value: {
      valueText?: string | null;
      valueNumber?: number | null;
      valueDate?: Date | null;
      valueBool?: boolean | null;
      valueOption?: string | null;
    },
  ) {
    const provided = (
      Object.entries(value) as [string, unknown][]
    ).filter(([, v]) => v !== undefined && v !== null);
    if (provided.length === 0)
      throw new BadRequestException("A value must be provided");
    if (provided.length > 1)
      throw new BadRequestException(
        "Only one value may be set; it must match the field type",
      );

    const [[key, val]] = provided as [[string, unknown]];

    switch (field.type) {
      case "text":
        if (key !== "valueText" || typeof val !== "string")
          throw new BadRequestException("Text fields take valueText");
        return { valueText: val };
      case "number":
        if (key !== "valueNumber" || typeof val !== "number" || !Number.isFinite(val))
          throw new BadRequestException("Number fields take valueNumber");
        return { valueNumber: val };
      case "date":
        if (key !== "valueDate" || !(val instanceof Date) || Number.isNaN(val.getTime()))
          throw new BadRequestException("Date fields take valueDate");
        return { valueDate: val };
      case "checkbox":
        if (key !== "valueBool" || typeof val !== "boolean")
          throw new BadRequestException("Checkbox fields take valueBool");
        return { valueBool: val };
      case "dropdown": {
        if (key !== "valueOption" || typeof val !== "string")
          throw new BadRequestException("Dropdown fields take valueOption");
        const names = (field.options ?? []).map((option) => option.name);
        if (!names.includes(val))
          throw new BadRequestException(
            `Option "${val}" does not exist on this field`,
          );
        return { valueOption: val };
      }
      default:
        throw new BadRequestException(`Unknown field type ${field.type}`);
    }
  }
}
