import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const RuleTriggerSchema = z.enum([
  "card_created",
  "card_moved",
  "due_date_set",
  "checklist_completed",
]);

export const RuleConditionsSchema = z
  .object({
    labelPublicId: z.string().min(12).optional(),
    memberPublicId: z.string().min(12).optional(),
    fromListPublicId: z.string().min(12).optional(),
    toListPublicId: z.string().min(12).optional(),
  })
  .nullable();

const MoveToListActionSchema = z.object({
  type: z.literal("move_to_list"),
  listPublicId: z.string().min(12),
});

const AddLabelActionSchema = z.object({
  type: z.literal("add_label"),
  labelPublicId: z.string().min(12),
});

const RemoveLabelActionSchema = z.object({
  type: z.literal("remove_label"),
  labelPublicId: z.string().min(12),
});

const AssignMemberActionSchema = z.object({
  type: z.literal("assign_member"),
  memberPublicId: z.string().min(12),
});

const SetDueDateActionSchema = z.object({
  type: z.literal("set_due_date"),
  daysFromNow: z.number().int().min(0).max(3650),
});

const ArchiveCardActionSchema = z.object({
  type: z.literal("archive_card"),
});

const CompleteChecklistsActionSchema = z.object({
  type: z.literal("complete_checklists"),
});

export const RuleActionSchema = z.discriminatedUnion("type", [
  MoveToListActionSchema,
  AddLabelActionSchema,
  RemoveLabelActionSchema,
  AssignMemberActionSchema,
  SetDueDateActionSchema,
  ArchiveCardActionSchema,
  CompleteChecklistsActionSchema,
]);

export const RuleResponseSchema = z.object({
  publicId: z.string(),
  boardPublicId: z.string(),
  name: z.string(),
  enabled: z.boolean(),
  trigger: RuleTriggerSchema,
  conditions: RuleConditionsSchema,
  actions: z.array(RuleActionSchema),
  createdAt: z.string(),
  updatedAt: z.string().nullable(),
});

export class RuleResponseDto extends createZodDto(RuleResponseSchema) {}

export const RuleListResponseSchema = z.object({
  results: z.array(RuleResponseSchema),
});

export class RuleListResponseDto extends createZodDto(
  RuleListResponseSchema,
) {}

export const CreateRuleSchema = z.object({
  name: z.string().min(1).max(100).describe("Rule name."),
  trigger: RuleTriggerSchema.describe("Event that fires the rule."),
  conditions: RuleConditionsSchema.optional().describe(
    "Optional conditions; all set fields must match.",
  ),
  actions: z
    .array(RuleActionSchema)
    .min(1)
    .max(10)
    .describe("Actions to run in order (max 10)."),
  enabled: z.boolean().optional().describe("Whether the rule is active."),
});

export class CreateRuleDto extends createZodDto(CreateRuleSchema) {}

export const UpdateRuleSchema = z.object({
  name: z.string().min(1).max(100).optional().describe("Rule name."),
  trigger: RuleTriggerSchema.optional().describe("Event that fires the rule."),
  conditions: RuleConditionsSchema.optional().describe(
    "Optional conditions; all set fields must match. Null clears them.",
  ),
  actions: z
    .array(RuleActionSchema)
    .min(1)
    .max(10)
    .optional()
    .describe("Actions to run in order (max 10)."),
  enabled: z.boolean().optional().describe("Whether the rule is active."),
});

export class UpdateRuleDto extends createZodDto(UpdateRuleSchema) {}
