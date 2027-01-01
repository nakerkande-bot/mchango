import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CollectionAccountsController } from './collection-accounts.controller.js';
import { CollectionAccountsService } from './collection-accounts.service.js';
import { GroupCategoriesController, GroupsController } from './groups.controller.js';
import { GroupDeletionService } from './deletion.service.js';
import { GroupsService } from './groups.service.js';
import { HistoryService } from './history.service.js';
import { GroupLifecycleService } from './lifecycle.service.js';

@Module({
  imports: [AuthModule],
  controllers: [GroupsController, GroupCategoriesController, CollectionAccountsController],
  providers: [GroupsService, GroupLifecycleService, GroupDeletionService, HistoryService, CollectionAccountsService],
})
export class GroupsModule {}
