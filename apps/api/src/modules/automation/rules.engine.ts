import { and, eq, isNull } from "drizzle-orm";

import type { dbClient } from "@kan/db/client";
import {
  cards,
  checklistItems,
  checklists,
  labels,
  lists,
  workspaceMembers,
} from "@kan/db/schema";
import type {
  RuleAction,
  RuleConditions,
  RuleTrigger,
} from "@kan/db/schema";
import * as cardRepo from "@kan/db/repository/card.repo";
import * as checklistRepo from "@kan/db/repository/checklist.repo";
import * as ruleRepo from "@kan/db/repository/rule.repo";
import { createLogger } from "@kan/logger";

const log = createLogger("automation");

export type { RuleTrigger, RuleAction, RuleConditions };

export interface AutomationEventContext {
  fromListPublicId?: string;
  toListPublicId?: string;
  labelPublicId?: string;
  memberPublicId?: string;
}

export interface AutomationEvent {
  boardId: number;
  cardPublicId: string;
  trigger: RuleTrigger;
  context: AutomationEventContext;
  actorUserId?: string;
}

const MAX_ACTIONS_PER_EVALUATION = 10;

const inFlightCardPublicIds = new Set<string>();

const conditionsMatch = (
  conditions: RuleConditions | null | undefined,
  context: AutomationEventContext,
): boolean => {
  if (!conditions) return true;
  const entries = Object.entries(conditions) as [
    keyof AutomationEventContext,
    string | null | undefined,
  ][];
  return entries.every(([key, value]) => {
    if (value === undefined || value === null) return true;
    return context[key] === value;
  });
};

const resolveListId = async (
  db: dbClient,
  boardId: number,
  listPublicId: string,
): Promise<number | null> => {
  const list = await db.query.lists.findFirst({
    columns: { id: true, boardId: true },
    where: and(eq(lists.publicId, listPublicId), isNull(lists.deletedAt)),
  });
  if (list?.boardId !== boardId) return null;
  return list.id;
};

const resolveLabelId = async (
  db: dbClient,
  boardId: number,
  labelPublicId: string,
): Promise<number | null> => {
  const label = await db.query.labels.findFirst({
    columns: { id: true, boardId: true },
    where: and(eq(labels.publicId, labelPublicId), isNull(labels.deletedAt)),
  });
  if (label?.boardId !== boardId) return null;
  return label.id;
};

const resolveMemberId = async (
  db: dbClient,
  workspaceId: number,
  memberPublicId: string,
): Promise<number | null> => {
  const member = await db.query.workspaceMembers.findFirst({
    columns: { id: true, workspaceId: true },
    where: and(
      eq(workspaceMembers.publicId, memberPublicId),
      eq(workspaceMembers.workspaceId, workspaceId),
      isNull(workspaceMembers.deletedAt),
    ),
  });
  if (!member) return null;
  return member.id;
};

const completeAllChecklists = async (db: dbClient, cardId: number) => {
  const cardChecklists = await db.query.checklists.findMany({
    columns: { id: true },
    where: and(
      eq(checklists.cardId, cardId),
      isNull(checklists.deletedAt),
    ),
  });
  for (const checklist of cardChecklists) {
    const items = await db.query.checklistItems.findMany({
      columns: { id: true, completed: true },
      where: and(
        eq(checklistItems.checklistId, checklist.id),
        isNull(checklistItems.deletedAt),
      ),
    });
    for (const item of items) {
      if (!item.completed) {
        await checklistRepo.updateItemById(db, {
          id: item.id,
          completed: true,
        });
      }
    }
  }
};

const executeAction = async (
  db: dbClient,
  action: RuleAction,
  args: { boardId: number; workspaceId: number; cardId: number; cardPublicId: string; archivedBy: string | null },
): Promise<void> => {
  switch (action.type) {
    case "move_to_list": {
      const listId = await resolveListId(db, args.boardId, action.listPublicId);
      if (listId === null) {
        log.warn(
          { listPublicId: action.listPublicId },
          "Automation: target list not found on board, skipping action",
        );
        return;
      }
      await cardRepo.reorder(db, { newListId: listId, slot: {}, cardId: args.cardId });
      return;
    }
    case "add_label": {
      const labelId = await resolveLabelId(db, args.boardId, action.labelPublicId);
      if (labelId === null) {
        log.warn(
          { labelPublicId: action.labelPublicId },
          "Automation: label not found on board, skipping action",
        );
        return;
      }
      await cardRepo.createCardLabelRelationship(db, {
        cardId: args.cardId,
        labelId,
      });
      return;
    }
    case "remove_label": {
      const labelId = await resolveLabelId(db, args.boardId, action.labelPublicId);
      if (labelId === null) {
        log.warn(
          { labelPublicId: action.labelPublicId },
          "Automation: label not found on board, skipping action",
        );
        return;
      }
      await cardRepo.hardDeleteCardLabelRelationship(db, {
        cardId: args.cardId,
        labelId,
      });
      return;
    }
    case "assign_member": {
      const memberId = await resolveMemberId(
        db,
        args.workspaceId,
        action.memberPublicId,
      );
      if (memberId === null) {
        log.warn(
          { memberPublicId: action.memberPublicId },
          "Automation: member not found in workspace, skipping action",
        );
        return;
      }
      await cardRepo.createCardMemberRelationship(db, {
        cardId: args.cardId,
        memberId,
      });
      return;
    }
    case "set_due_date": {
      const dueDate = new Date(
        Date.now() + action.daysFromNow * 24 * 60 * 60 * 1000,
      );
      await cardRepo.update(db, { dueDate }, { cardPublicId: args.cardPublicId });
      return;
    }
    case "archive_card": {
      if (args.archivedBy) {
        await cardRepo.archive(db, {
          cardId: args.cardId,
          archivedAt: new Date(),
          archivedBy: args.archivedBy,
        });
      } else {
        await db
          .update(cards)
          .set({ archivedAt: new Date() })
          .where(eq(cards.id, args.cardId));
      }
      return;
    }
    case "complete_checklists": {
      await completeAllChecklists(db, args.cardId);
      return;
    }
  }
};

export async function evaluateRules(
  db: dbClient,
  event: AutomationEvent,
): Promise<void> {
  if (inFlightCardPublicIds.has(event.cardPublicId)) return;
  inFlightCardPublicIds.add(event.cardPublicId);
  try {
    const rules = await ruleRepo.listEnabledByBoardAndTrigger(
      db,
      event.boardId,
      event.trigger,
    );

    let executed = 0;
    for (const rule of rules) {
      if (executed >= MAX_ACTIONS_PER_EVALUATION) break;
      if (!rule.enabled) continue;
      try {
        if (!conditionsMatch(rule.conditions, event.context)) continue;

        const card = await cardRepo.getWorkspaceAndCardIdByCardPublicId(
          db,
          event.cardPublicId,
        );
        if (!card) {
          log.warn(
            { cardPublicId: event.cardPublicId },
            "Automation: card not found, skipping rule",
          );
          continue;
        }

        const actions = rule.actions.slice(
          0,
          MAX_ACTIONS_PER_EVALUATION - executed,
        );
        for (const action of actions) {
          await executeAction(db, action, {
            boardId: event.boardId,
            workspaceId: card.workspaceId,
            cardId: card.id,
            cardPublicId: event.cardPublicId,
            archivedBy: event.actorUserId ?? card.createdBy,
          });
          executed += 1;
        }
      } catch (error) {
        log.error(
          { err: error, rulePublicId: rule.publicId },
          "Automation: rule failed",
        );
      }
    }
  } finally {
    inFlightCardPublicIds.delete(event.cardPublicId);
  }
}
