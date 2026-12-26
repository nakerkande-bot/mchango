import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { PHOTO_REMOVAL_REASONS, PhotosService } from '../profile/photos.service.js';
import { Reason, Search } from './admin.schemas.js';
import type { StaffMember } from './staff-auth.service.js';
import { CAN, CurrentStaff, Roles, StaffGuard } from './staff.guard.js';
import { MembersService } from './members.service.js';

const RemovePhoto = z.object({
  reason: z.enum(PHOTO_REMOVAL_REASONS, 'Choisissez le motif du retrait.'),
  version: z.string().regex(/^[0-9a-f]{12}$/),
});

/** Membres : recherche, fiche, blocage, appareils et photo de profil. */
@Controller('admin')
export class MembersController {
  constructor(
    private readonly members: MembersService,
    private readonly photos: PhotosService,
  ) {}

  @Get('users')
  @UseGuards(StaffGuard)
  users(@CurrentStaff() staff: StaffMember, @Query() query: unknown) {
    const { q, page } = parseBody(Search, query);
    return this.members.searchUsers(staff, q, page);
  }

  @Get('users/:id')
  @UseGuards(StaffGuard)
  user(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.members.user(staff, id);
  }

  @Post('users/:id/block')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.blockUsers)
  block(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.members.setUserBlocked(staff, id, true, parseBody(Reason, body).reason);
  }

  @Post('users/:id/unblock')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.blockUsers)
  unblock(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.members.setUserBlocked(staff, id, false, parseBody(Reason, body ?? {}).reason);
  }

  @Post('users/:id/devices/:deviceId/revoke')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.blockUsers)
  revokeDevice(
    @CurrentStaff() staff: StaffMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.members.revokeDevice(staff, id, deviceId);
  }

  @Get('users/:id/photo')
  @UseGuards(StaffGuard)
  @Roles(...CAN.moderatePhotos)
  async photo(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const p = await this.photos.getForStaff(id);
    res.set({ 'Content-Type': p.content_type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(p.bytes);
  }

  @Post('users/:id/photo/remove')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.moderatePhotos)
  removePhoto(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { reason, version } = parseBody(RemovePhoto, body);
    return this.photos.remove(staff.id, id, reason, version);
  }
}
