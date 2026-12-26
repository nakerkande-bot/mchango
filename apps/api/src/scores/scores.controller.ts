import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { AccessGuard, CurrentAuth } from '../auth/access.guard.js';
import type { AccessTokenClaims } from '../auth/auth.service.js';
import { ScoresService } from './scores.service.js';

@Controller()
@UseGuards(AccessGuard)
export class ScoresController {
  constructor(private readonly scores: ScoresService) {}

  /** Score de la tontine et de ses membres, pour les membres seulement. */
  @Get('groups/:id/scores')
  forGroup(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) groupId: string) {
    return this.scores.forGroup(auth.sub, groupId);
  }
}
