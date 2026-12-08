import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const isoDate = z.iso.datetime();

export const CustomFieldTypeSchema = z.enum([
  "text",
  "number",
  "date",
  "dropdown",
  "checkbox",
]);

export type CustomFieldType = z.infer<typeof CustomFieldTypeSchema>;

export const DropdownOptionSchema = z.object({
  name: z.string().min(1).max(100).describe("Dropdown option name."),
  colourCode: z
    .string()
    .length(7)
    .nullable()
    .describe("Option colour as a hex code, e.g. #0d9488."),
});

export const CustomFieldResponseSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  type: CustomFieldTypeSchema,
  options: z.array(DropdownOptionSchema).nullable(),
  index: z.number().describe("Zero-based position on the board."),
});

export class CustomFieldResponseDto extends createZodDto(
  CustomFieldResponseSchema,
) {}

export const CustomFieldListResponseSchema = z.object({
  fields: z.array(CustomFieldResponseSchema),
});

export class CustomFieldListResponseDto extends createZodDto(
  CustomFieldListResponseSchema,
) {}

export const CreateCustomFieldSchema = z.object({
  name: z.string().min(1).max(100).describe("Custom field name."),
  type: CustomFieldTypeSchema.describe("Custom field type."),
  options: z
    .array(DropdownOptionSchema)
    .min(1)
    .max(50)
    .optional()
    .describe("Options for dropdown fields."),
  index: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Zero-based position on the board."),
  afterFieldPublicId: z
    .string()
    .min(12)
    .optional()
    .describe("Put the field straight after this field. Use instead of index."),
  beforeFieldPublicId: z
    .string()
    .min(12)
    .optional()
    .describe("Put the field straight before this field. Use instead of index."),
});

export class CreateCustomFieldDto extends createZodDto(
  CreateCustomFieldSchema,
) {}

export const UpdateCustomFieldSchema = z.object({
  name: z.string().min(1).max(100).optional().describe("New field name."),
  options: z
    .array(DropdownOptionSchema)
    .min(1)
    .max(50)
    .nullable()
    .optional()
    .describe("New options for dropdown fields."),
  index: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Zero-based position on the board."),
  afterFieldPublicId: z
    .string()
    .min(12)
    .optional()
    .describe("Put the field straight after this field. Use instead of index."),
  beforeFieldPublicId: z
    .string()
    .min(12)
    .optional()
    .describe("Put the field straight before this field. Use instead of index."),
});

export class UpdateCustomFieldDto extends createZodDto(
  UpdateCustomFieldSchema,
) {}

export const DeleteCustomFieldResponseSchema = z.object({
  success: z.boolean(),
});

export class DeleteCustomFieldResponseDto extends createZodDto(
  DeleteCustomFieldResponseSchema,
) {}

// Value mapping: text -> valueText, number -> valueNumber, date -> valueDate,
// dropdown -> valueOption, checkbox -> valueBool. Only the column matching the
// field type may be set; the rest stay null.
export const SetCustomFieldValueSchema = z.object({
  valueText: z
    .string()
    .max(1000)
    .nullable()
    .optional()
    .describe("Value for text fields."),
  valueNumber: z.number().nullable().optional().describe("Value for number fields."),
  valueDate: isoDate
    .transform((value) => new Date(value))
    .nullable()
    .optional()
    .describe("Value for date fields in ISO 8601."),
  valueBool: z.boolean().nullable().optional().describe("Value for checkbox fields."),
  valueOption: z
    .string()
    .min(1)
    .max(100)
    .nullable()
    .optional()
    .describe("Selected option name for dropdown fields."),
});

export class SetCustomFieldValueDto extends createZodDto(
  SetCustomFieldValueSchema,
) {}

export const CustomFieldValueResponseSchema = z.object({
  fieldPublicId: z.string(),
  valueText: z.string().nullable(),
  valueNumber: z.number().nullable(),
  valueDate: isoDate.nullable(),
  valueBool: z.boolean().nullable(),
  valueOption: z.string().nullable(),
});

export class CustomFieldValueResponseDto extends createZodDto(
  CustomFieldValueResponseSchema,
) {}

export const CardCustomFieldsResponseSchema = z.object({
  fields: z.array(CustomFieldResponseSchema),
  values: z.array(CustomFieldValueResponseSchema),
});

export class CardCustomFieldsResponseDto extends createZodDto(
  CardCustomFieldsResponseSchema,
) {}
