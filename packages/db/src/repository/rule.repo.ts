import { and, eq } from "drizzle-orm";

import type { dbClient } from "@kan/db/client";
import type {
  RuleAction,
  RuleConditions,
  RuleTrigger,
} from "@kan/db/schema";
import { boardRules } from "@kan/db/schema";
import { generateUID } from "@kan/shared/utils";

export type { RuleTrigger, RuleAction, RuleConditions };
export type RuleActions = RuleAction[];

export const listByBoard = (db: dbClient, boardId: number) =>
  db.query.boardRules.findMany({
    where: eq(boardRules.boardId, boardId),
    orderBy: (rules, { asc }) => [asc(rules.id)],
  });

export const listEnabledByBoardAndTrigger = (
  db: dbClient,
  boardId: number,
  trigger: RuleTrigger,
) =>
  db.query.boardRules.findMany({
    where: and(
      eq(boardRules.boardId, boardId),
      eq(boardRules.trigger, trigger),
      eq(boardRules.enabled, true),
    ),
    orderBy: (rules, { asc }) => [asc(rules.id)],
  });

export const getByPublicId = (db: dbClient, rulePublicId: string) =>
  db.query.boardRules.findFirst({
    where: eq(boardRules.publicId, rulePublicId),
  });

export const create = async (
  db: dbClient,
  input: {
    boardId: number;
    name: string;
    trigger: RuleTrigger;
    conditions: RuleConditions | null;
    actions: RuleActions;
    enabled?: boolean;
    createdBy: string;
  },
) => {
  const [result] = await db
    .insert(boardRules)
    .values({
      publicId: generateUID(),
      boardId: input.boardId,
      name: input.name,
      trigger: input.trigger,
      conditions: input.conditions,
      actions: input.actions,
      enabled: input.enabled ?? true,
      createdBy: input.createdBy,
    })
    .returning();

  return result;
};

export const updateById = async (
  db: dbClient,
  id: number,
  input: {
    name?: string;
    trigger?: RuleTrigger;
    conditions?: RuleConditions | null;
    actions?: RuleActions;
    enabled?: boolean;
  },
) => {
  const [result] = await db
    .update(boardRules)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.trigger !== undefined ? { trigger: input.trigger } : {}),
      ...(input.conditions !== undefined
        ? { conditions: input.conditions }
        : {}),
      ...(input.actions !== undefined ? { actions: input.actions } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      updatedAt: new Date(),
    })
    .where(eq(boardRules.id, id))
    .returning();

  return result;
};

export const toggleById = async (
  db: dbClient,
  id: number,
  enabled: boolean,
) => {
  const [result] = await db
    .update(boardRules)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(boardRules.id, id))
    .returning();

  return result;
};

export const deleteById = async (db: dbClient, id: number) => {
  const [result] = await db
    .delete(boardRules)
    .where(eq(boardRules.id, id))
    .returning({ id: boardRules.id });

  return result;
};
