import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { GROUP_CATEGORIES } from '../groups/categories.js';
import { parseBody } from '../common/parse-body.js';
import { Reason, Search } from './admin.schemas.js';
import type { StaffMember } from './staff-auth.service.js';
import { CAN, CurrentStaff, Roles, StaffGuard } from './staff.guard.js';
import { MemberRemovalService } from './member-removal.service.js';
import { TontinesService } from './tontines.service.js';

const GroupSearch = Search.extend({ category: z.enum([...GROUP_CATEGORIES, '']).default('') });

/** Tontines : recherche, fiche, suspension, retrait d'un participant. */
@Controller('admin')
export class TontinesController {
  constructor(
    private readonly tontines: TontinesService,
    private readonly removals: MemberRemovalService,
  ) {}

  @Get('groups')
  @UseGuards(StaffGuard)
  groups(@Query() query: unknown) {
    const { q, status, category, page } = parseBody(GroupSearch, query);
    return this.tontines.searchGroups(q, status, category, page);
  }

  @Get('groups/:id')
  @UseGuards(StaffGuard)
  group(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.tontines.group(staff, id);
  }

  @Post('groups/:id/suspend')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.suspendGroups)
  suspend(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.tontines.setGroupSuspended(staff, id, true, parseBody(Reason, body).reason);
  }

  @Post('groups/:id/reactivate')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.suspendGroups)
  reactivate(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.tontines.setGroupSuspended(staff, id, false, parseBody(Reason, body ?? {}).reason);
  }

  @Post('groups/:id/members/:userId/remove')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.removeMembers)
  removeMember(
    @CurrentStaff() staff: StaffMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: unknown,
  ) {
    return this.removals.remove(staff, id, userId, parseBody(Reason, body).reason);
  }
}
