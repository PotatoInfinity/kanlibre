import { Module } from "@nestjs/common";

import {
  BoardCustomFieldController,
  CardCustomFieldController,
} from "./custom-field.controller.js";
import { CustomFieldService } from "./custom-field.service.js";

@Module({
  controllers: [BoardCustomFieldController, CardCustomFieldController],
  providers: [CustomFieldService],
  exports: [CustomFieldService],
})
export class CustomFieldModule {}
