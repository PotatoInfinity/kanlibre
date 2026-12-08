import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { stripHtml } from "@kan/shared/utils";

const isoDate = z.iso.datetime();

const assignedMemberPublicIdInput = z
  .string()
  .min(12)
  .nullable()
  .optional()
  .describe(
    "Public ID of the workspace member assigned to the item, or null to unassign.",
  );

const dueDateInput = isoDate
  .transform((value) => new Date(value))
  .nullable()
  .optional()
  .describe("Due date in ISO 8601, or null to clear it.");

const dueDateOutput = isoDate.nullable();

export const ChecklistResponseSchema = z.object({
  publicId: z.string(),
  name: z.string(),
});

export const CreateChecklistSchema = z.object({
  name: z.string().min(1).max(255).describe("Checklist name."),
});

export class CreateChecklistDto extends createZodDto(CreateChecklistSchema) {}

export const UpdateChecklistSchema = z.object({
  name: z.string().min(1).max(255).describe("New checklist name."),
});

export class UpdateChecklistDto extends createZodDto(UpdateChecklistSchema) {}

export const DeleteChecklistResponseSchema = z.object({
  success: z.boolean(),
});

export class DeleteChecklistResponseDto extends createZodDto(
  DeleteChecklistResponseSchema,
) {}

export const ChecklistItemResponseSchema = z.object({
  publicId: z.string(),
  title: z.string(),
  completed: z.boolean(),
  dueDate: dueDateOutput.describe("Due date in ISO 8601, if set."),
  assignedMemberPublicId: z
    .string()
    .nullable()
    .describe("Public ID of the assigned workspace member, if any."),
});

export class ChecklistItemResponseDto extends createZodDto(
  ChecklistItemResponseSchema,
) {}

export const ChecklistDetailResponseSchema = ChecklistResponseSchema.extend({
  cardPublicId: z.string(),
  items: z.array(
    ChecklistItemResponseSchema.extend({
      index: z.number().describe("Zero-based position in the checklist."),
    }),
  ),
});

export class ChecklistDetailResponseDto extends createZodDto(
  ChecklistDetailResponseSchema,
) {}

export const CreateChecklistItemSchema = z.object({
  title: z
    .string()
    .min(1)
    .max(500)
    .transform(stripHtml)
    .describe("Checklist item text."),
  dueDate: dueDateInput,
  assignedMemberPublicId: assignedMemberPublicIdInput,
});

export class CreateChecklistItemDto extends createZodDto(
  CreateChecklistItemSchema,
) {}

export const UpdateChecklistItemSchema = z.object({
  title: z
    .string()
    .min(1)
    .max(500)
    .transform(stripHtml)
    .optional()
    .describe("New checklist item text."),
  completed: z.boolean().optional().describe("Whether the item is done."),
  dueDate: dueDateInput,
  assignedMemberPublicId: assignedMemberPublicIdInput,
  index: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Zero-based position within the checklist."),
  afterItemPublicId: z
    .string()
    .min(12)
    .optional()
    .describe("Put the item straight after this item. Use instead of index."),
  beforeItemPublicId: z
    .string()
    .min(12)
    .optional()
    .describe("Put the item straight before this item. Use instead of index."),
});

export class UpdateChecklistItemDto extends createZodDto(
  UpdateChecklistItemSchema,
) {}
