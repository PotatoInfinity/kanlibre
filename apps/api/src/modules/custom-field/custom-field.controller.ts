import { Body, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import { ApiOperation, ApiParam } from "@nestjs/swagger";
import { ZodResponse } from "nestjs-zod";

import type { User } from "../../common/interfaces/user.interface.js";
import { AuthenticatedController } from "../../common/decorators/authenticated-controller.decorator.js";
import { CurrentUser } from "../../common/decorators/current-user.decorator.js";
import { NoContent } from "../../common/decorators/no-content.decorator.js";
import { CustomFieldService } from "./custom-field.service.js";
import {
  CardCustomFieldsResponseDto,
  CreateCustomFieldDto,
  CustomFieldListResponseDto,
  CustomFieldResponseDto,
  CustomFieldValueResponseDto,
  DeleteCustomFieldResponseDto,
  SetCustomFieldValueDto,
  UpdateCustomFieldDto,
} from "./dto/custom-field.dto.js";

@AuthenticatedController("Boards", "boards")
export class BoardCustomFieldController {
  constructor(private readonly customFieldService: CustomFieldService) {}

  @Get(":boardPublicId/custom-fields")
  @ApiOperation({
    operationId: "listCustomFields",
    summary: "List a board's custom field definitions",
  })
  @ApiParam({ name: "boardPublicId" })
  @ZodResponse({ status: 200, type: CustomFieldListResponseDto })
  async list(
    @CurrentUser() user: User,
    @Param("boardPublicId") boardPublicId: string,
  ): Promise<CustomFieldListResponseDto> {
    return this.customFieldService.listBoardFields({
      boardPublicId,
      userId: user.id,
    });
  }

  @Post(":boardPublicId/custom-fields")
  @ApiOperation({
    operationId: "createCustomField",
    summary: "Add a custom field definition to a board",
  })
  @ApiParam({ name: "boardPublicId" })
  @ZodResponse({ status: 201, type: CustomFieldResponseDto })
  async create(
    @CurrentUser() user: User,
    @Param("boardPublicId") boardPublicId: string,
    @Body() input: CreateCustomFieldDto,
  ): Promise<CustomFieldResponseDto> {
    return this.customFieldService.createBoardField({
      boardPublicId,
      name: input.name,
      type: input.type,
      ...(input.options !== undefined ? { options: input.options } : {}),
      ...(input.index !== undefined ? { index: input.index } : {}),
      ...(input.afterFieldPublicId !== undefined
        ? { afterFieldPublicId: input.afterFieldPublicId }
        : {}),
      ...(input.beforeFieldPublicId !== undefined
        ? { beforeFieldPublicId: input.beforeFieldPublicId }
        : {}),
      userId: user.id,
    });
  }

  @Patch("custom-fields/:fieldPublicId")
  @ApiOperation({
    operationId: "updateCustomField",
    summary: "Rename, re-option or reorder a custom field",
  })
  @ApiParam({ name: "fieldPublicId" })
  @ZodResponse({ status: 200, type: CustomFieldResponseDto })
  async update(
    @CurrentUser() user: User,
    @Param("fieldPublicId") fieldPublicId: string,
    @Body() input: UpdateCustomFieldDto,
  ): Promise<CustomFieldResponseDto> {
    return this.customFieldService.updateField({
      fieldPublicId,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.options !== undefined ? { options: input.options } : {}),
      ...(input.index !== undefined ? { index: input.index } : {}),
      ...(input.afterFieldPublicId !== undefined
        ? { afterFieldPublicId: input.afterFieldPublicId }
        : {}),
      ...(input.beforeFieldPublicId !== undefined
        ? { beforeFieldPublicId: input.beforeFieldPublicId }
        : {}),
      userId: user.id,
    });
  }

  @Delete("custom-fields/:fieldPublicId")
  @ApiOperation({
    operationId: "deleteCustomField",
    summary: "Delete a custom field and its values",
  })
  @ApiParam({ name: "fieldPublicId" })
  @NoContent()
  async delete(
    @CurrentUser() user: User,
    @Param("fieldPublicId") fieldPublicId: string,
  ): Promise<void> {
    await this.customFieldService.deleteField({
      fieldPublicId,
      userId: user.id,
    });
  }
}

@AuthenticatedController("Cards", "cards")
export class CardCustomFieldController {
  constructor(private readonly customFieldService: CustomFieldService) {}

  @Get(":cardPublicId/custom-fields")
  @ApiOperation({
    operationId: "getCardCustomFields",
    summary: "Get a card's custom field definitions and values",
  })
  @ApiParam({ name: "cardPublicId" })
  @ZodResponse({ status: 200, type: CardCustomFieldsResponseDto })
  async get(
    @CurrentUser() user: User,
    @Param("cardPublicId") cardPublicId: string,
  ): Promise<CardCustomFieldsResponseDto> {
    return this.customFieldService.getCardCustomFields({
      cardPublicId,
      userId: user.id,
    });
  }

  @Put(":cardPublicId/custom-fields/:fieldPublicId")
  @ApiOperation({
    operationId: "setCardCustomFieldValue",
    summary: "Set a custom field value on a card",
  })
  @ApiParam({ name: "cardPublicId" })
  @ApiParam({ name: "fieldPublicId" })
  @ZodResponse({ status: 200, type: CustomFieldValueResponseDto })
  async set(
    @CurrentUser() user: User,
    @Param("cardPublicId") cardPublicId: string,
    @Param("fieldPublicId") fieldPublicId: string,
    @Body() input: SetCustomFieldValueDto,
  ): Promise<CustomFieldValueResponseDto> {
    return this.customFieldService.setCardValue({
      cardPublicId,
      fieldPublicId,
      ...(input.valueText !== undefined ? { valueText: input.valueText } : {}),
      ...(input.valueNumber !== undefined
        ? { valueNumber: input.valueNumber }
        : {}),
      ...(input.valueDate !== undefined ? { valueDate: input.valueDate } : {}),
      ...(input.valueBool !== undefined ? { valueBool: input.valueBool } : {}),
      ...(input.valueOption !== undefined
        ? { valueOption: input.valueOption }
        : {}),
      userId: user.id,
    });
  }

  @Delete(":cardPublicId/custom-fields/:fieldPublicId")
  @ApiOperation({
    operationId: "unsetCardCustomFieldValue",
    summary: "Clear a custom field value on a card",
  })
  @ApiParam({ name: "cardPublicId" })
  @ApiParam({ name: "fieldPublicId" })
  @ZodResponse({ status: 200, type: DeleteCustomFieldResponseDto })
  async unset(
    @CurrentUser() user: User,
    @Param("cardPublicId") cardPublicId: string,
    @Param("fieldPublicId") fieldPublicId: string,
  ): Promise<DeleteCustomFieldResponseDto> {
    return this.customFieldService.unsetCardValue({
      cardPublicId,
      fieldPublicId,
      userId: user.id,
    });
  }
}
