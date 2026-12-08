import { Body, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiOperation, ApiParam } from "@nestjs/swagger";
import { ZodResponse } from "nestjs-zod";

import type { User } from "../../common/interfaces/user.interface.js";
import { AuthenticatedController } from "../../common/decorators/authenticated-controller.decorator.js";
import { CurrentUser } from "../../common/decorators/current-user.decorator.js";
import { NoContent } from "../../common/decorators/no-content.decorator.js";
import { AutomationService } from "./automation.service.js";
import {
  CreateRuleDto,
  RuleListResponseDto,
  RuleResponseDto,
  UpdateRuleDto,
} from "./dto/automation.dto.js";

@AuthenticatedController("Automation", "boards/:boardPublicId/rules")
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  @Get()
  @ApiOperation({
    operationId: "getBoardRules",
    summary: "List a board's automation rules",
  })
  @ApiParam({ name: "boardPublicId" })
  @ZodResponse({ status: 200, type: RuleListResponseDto })
  async list(
    @CurrentUser() user: User,
    @Param("boardPublicId") boardPublicId: string,
  ): Promise<RuleListResponseDto> {
    return {
      results: await this.automationService.list({
        boardPublicId,
        userId: user.id,
      }),
    };
  }

  @Post()
  @ApiOperation({
    operationId: "createBoardRule",
    summary: "Create a board automation rule",
  })
  @ApiParam({ name: "boardPublicId" })
  @ZodResponse({ status: 201, type: RuleResponseDto })
  async create(
    @CurrentUser() user: User,
    @Param("boardPublicId") boardPublicId: string,
    @Body() input: CreateRuleDto,
  ): Promise<RuleResponseDto> {
    return this.automationService.create({
      boardPublicId,
      name: input.name,
      trigger: input.trigger,
      conditions: input.conditions ?? null,
      actions: input.actions,
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      userId: user.id,
    });
  }
}

@AuthenticatedController("Automation", "rules")
export class RuleController {
  constructor(private readonly automationService: AutomationService) {}

  @Patch(":rulePublicId")
  @ApiOperation({
    operationId: "updateBoardRule",
    summary: "Update a board automation rule",
  })
  @ApiParam({ name: "rulePublicId" })
  @ZodResponse({ status: 200, type: RuleResponseDto })
  async update(
    @CurrentUser() user: User,
    @Param("rulePublicId") rulePublicId: string,
    @Body() input: UpdateRuleDto,
  ): Promise<RuleResponseDto> {
    return this.automationService.update({
      rulePublicId,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.trigger !== undefined ? { trigger: input.trigger } : {}),
      ...(input.conditions !== undefined
        ? { conditions: input.conditions }
        : {}),
      ...(input.actions !== undefined ? { actions: input.actions } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      userId: user.id,
    });
  }

  @Delete(":rulePublicId")
  @ApiOperation({
    operationId: "deleteBoardRule",
    summary: "Delete a board automation rule",
  })
  @ApiParam({ name: "rulePublicId" })
  @NoContent()
  async delete(
    @CurrentUser() user: User,
    @Param("rulePublicId") rulePublicId: string,
  ): Promise<void> {
    await this.automationService.remove({
      rulePublicId,
      userId: user.id,
    });
  }
}
