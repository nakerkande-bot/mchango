import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { GroupCategoriesController, GroupsController } from './groups.controller.js';
import { GroupDeletionService } from './deletion.service.js';
import { GroupsService } from './groups.service.js';
import { HistoryService } from './history.service.js';
import { GroupLifecycleService } from './lifecycle.service.js';

@Module({
  imports: [AuthModule],
  controllers: [GroupsController, GroupCategoriesController],
  providers: [GroupsService, GroupLifecycleService, GroupDeletionService, HistoryService],
})
export class GroupsModule {}
