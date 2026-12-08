import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";

import type {
  RuleAction,
  RuleConditions,
  RuleTrigger,
} from "@kan/db/schema";
import * as boardRepo from "@kan/db/repository/board.repo";
import * as ruleRepo from "@kan/db/repository/rule.repo";
import {
  assertBoardAccess,
  assertPermission,
} from "@kan/server/utils/permissions";

import { assertFound } from "../../common/assert-found.util.js";
import { db } from "../../common/session.util.js";

interface ResolvedBoard {
  id: number;
  workspaceId: number;
  type: string;
  publicId: string;
}

interface RuleRow {
  publicId: string;
  name: string;
  enabled: boolean;
  trigger: string;
  conditions: RuleConditions | null;
  actions: RuleAction[];
  createdAt: Date;
  updatedAt: Date | null;
}

const toResponse = (rule: RuleRow, boardPublicId: string) => ({
  publicId: rule.publicId,
  boardPublicId,
  name: rule.name,
  enabled: rule.enabled,
  trigger: rule.trigger as RuleTrigger,
  conditions: rule.conditions,
  actions: rule.actions,
  createdAt: rule.createdAt.toISOString(),
  updatedAt: rule.updatedAt?.toISOString() ?? null,
});

@Injectable()
export class AutomationService {
  private async board(boardPublicId: string): Promise<ResolvedBoard> {
    const board = await assertFound(
      boardRepo.getWorkspaceAndBoardIdByBoardPublicId(db, boardPublicId),
      `Board with public ID ${boardPublicId} not found`,
    );
    if (board.deletedAt)
      throw new BadRequestException(
        `Board with public ID ${boardPublicId} not found`,
      );
    return {
      id: board.id,
      workspaceId: board.workspaceId,
      type: board.type,
      publicId: boardPublicId,
    };
  }

  private async authorize(board: ResolvedBoard, userId: string) {
    await assertPermission(db, userId, board.workspaceId, "card:edit");
    await assertBoardAccess(db, userId, {
      id: board.id,
      workspaceId: board.workspaceId,
      type: board.type,
    });
  }

  private async validateReferences(
    board: ResolvedBoard,
    input: {
      conditions?: RuleConditions | null;
      actions?: RuleAction[];
    },
  ) {
    const listPublicIds = new Set<string>();
    const labelPublicIds = new Set<string>();
    const memberPublicIds = new Set<string>();

    if (input.conditions) {
      if (input.conditions.labelPublicId)
        labelPublicIds.add(input.conditions.labelPublicId);
      if (input.conditions.memberPublicId)
        memberPublicIds.add(input.conditions.memberPublicId);
      if (input.conditions.fromListPublicId)
        listPublicIds.add(input.conditions.fromListPublicId);
      if (input.conditions.toListPublicId)
        listPublicIds.add(input.conditions.toListPublicId);
    }

    for (const action of input.actions ?? []) {
      if (action.type === "move_to_list")
        listPublicIds.add(action.listPublicId);
      if (action.type === "add_label" || action.type === "remove_label")
        labelPublicIds.add(action.labelPublicId);
      if (action.type === "assign_member")
        memberPublicIds.add(action.memberPublicId);
    }

    const unknown: string[] = [];

    for (const listPublicId of listPublicIds) {
      const list = await db.query.lists.findFirst({
        columns: { id: true, boardId: true },
        where: (lists, { eq, and, isNull }) =>
          and(
            eq(lists.publicId, listPublicId),
            isNull(lists.deletedAt),
          ),
      });
      if (list?.boardId !== board.id) unknown.push(`list:${listPublicId}`);
    }

    for (const labelPublicId of labelPublicIds) {
      const label = await db.query.labels.findFirst({
        columns: { id: true, boardId: true },
        where: (labels, { eq, and, isNull }) =>
          and(
            eq(labels.publicId, labelPublicId),
            isNull(labels.deletedAt),
          ),
      });
      if (label?.boardId !== board.id)
        unknown.push(`label:${labelPublicId}`);
    }

    for (const memberPublicId of memberPublicIds) {
      const member = await db.query.workspaceMembers.findFirst({
        columns: { id: true, workspaceId: true },
        where: (members, { eq, and, isNull }) =>
          and(
            eq(members.publicId, memberPublicId),
            eq(members.workspaceId, board.workspaceId),
            isNull(members.deletedAt),
          ),
      });
      if (!member) unknown.push(`member:${memberPublicId}`);
    }

    if (unknown.length > 0) {
      throw new BadRequestException(
        `Unknown or out-of-board references: ${unknown.join(", ")}`,
      );
    }
  }

  async list(input: { boardPublicId: string; userId: string }) {
    const board = await this.board(input.boardPublicId);
    await this.authorize(board, input.userId);
    const rules = await ruleRepo.listByBoard(db, board.id);
    return rules.map((rule) => toResponse(rule, input.boardPublicId));
  }

  async create(input: {
    boardPublicId: string;
    name: string;
    trigger: RuleTrigger;
    conditions?: RuleConditions | null;
    actions: RuleAction[];
    enabled?: boolean;
    userId: string;
  }) {
    const board = await this.board(input.boardPublicId);
    await this.authorize(board, input.userId);
    await this.validateReferences(board, {
      conditions: input.conditions ?? null,
      actions: input.actions,
    });

    const rule = await ruleRepo.create(db, {
      boardId: board.id,
      name: input.name,
      trigger: input.trigger,
      conditions: input.conditions ?? null,
      actions: input.actions,
      enabled: input.enabled,
      createdBy: input.userId,
    });
    if (!rule) throw new InternalServerErrorException("Failed to create rule");
    return toResponse(rule, input.boardPublicId);
  }

  async update(input: {
    rulePublicId: string;
    name?: string;
    trigger?: RuleTrigger;
    conditions?: RuleConditions | null;
    actions?: RuleAction[];
    enabled?: boolean;
    userId: string;
  }) {
    const existing = await assertFound(
      ruleRepo.getByPublicId(db, input.rulePublicId),
      `Rule with public ID ${input.rulePublicId} not found`,
    );
    const boardRow = await assertFound(
      (async () => {
        const row = await db.query.boards.findFirst({
          columns: { id: true, workspaceId: true, type: true, publicId: true },
          where: (boards, { eq }) => eq(boards.id, existing.boardId),
        });
        return row;
      })(),
      `Board for rule ${input.rulePublicId} not found`,
    );
    await this.authorize(boardRow, input.userId);

    if (
      input.conditions !== undefined ||
      input.actions !== undefined
    ) {
      await this.validateReferences(boardRow, {
        conditions:
          input.conditions !== undefined
            ? input.conditions
            : (existing.conditions ?? null),
        actions: input.actions ?? existing.actions,
      });
    }

    const updated = await ruleRepo.updateById(db, existing.id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.trigger !== undefined ? { trigger: input.trigger } : {}),
      ...(input.conditions !== undefined
        ? { conditions: input.conditions }
        : {}),
      ...(input.actions !== undefined ? { actions: input.actions } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    });
    if (!updated)
      throw new InternalServerErrorException("Failed to update rule");
    return toResponse(updated, boardRow.publicId);
  }

  async remove(input: { rulePublicId: string; userId: string }) {
    const existing = await assertFound(
      ruleRepo.getByPublicId(db, input.rulePublicId),
      `Rule with public ID ${input.rulePublicId} not found`,
    );
    const boardRow = await assertFound(
      (async () => {
        const row = await db.query.boards.findFirst({
          columns: { id: true, workspaceId: true, type: true, publicId: true },
          where: (boards, { eq }) => eq(boards.id, existing.boardId),
        });
        return row;
      })(),
      `Board for rule ${input.rulePublicId} not found`,
    );
    await this.authorize(boardRow, input.userId);
    await ruleRepo.deleteById(db, existing.id);
    return { success: true };
  }
}
