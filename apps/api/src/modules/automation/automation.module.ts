import { Module } from "@nestjs/common";

import {
  AutomationController,
  RuleController,
} from "./automation.controller.js";
import { AutomationService } from "./automation.service.js";

@Module({
  controllers: [AutomationController, RuleController],
  providers: [AutomationService],
  exports: [AutomationService],
})
export class AutomationModule {}
