import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { CHAIN_ID, Search } from './admin.schemas.js';
import type { StaffMember } from './staff-auth.service.js';
import { CAN, CurrentStaff, Roles, StaffGuard } from './staff.guard.js';
import { DisputesService } from './disputes.service.js';
import { AuditLogService } from './audit-log.service.js';

const Decision = z.object({ decision: z.enum(['reject', 'note']), note: z.string().max(1000) });
const AuditQuery = z.object({
  chain: z.string().max(60).default('staff'),
  beforeSeq: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
const ChainParam = z.object({ chainId: z.string().regex(CHAIN_ID, 'Chaîne inconnue.') });

/** Contrôle : litiges et journal infalsifiable. */
@Controller('admin')
export class OversightController {
  constructor(
    private readonly disputeService: DisputesService,
    private readonly log: AuditLogService,
  ) {}

  @Get('disputes')
  @UseGuards(StaffGuard)
  disputes(@CurrentStaff() staff: StaffMember, @Query() query: unknown) {
    return this.disputeService.list(staff, parseBody(Search, query).status);
  }

  @Post('disputes/:id/decide')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.decideDisputes)
  decide(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const input = parseBody(Decision, body);
    return this.disputeService.decideDispute(staff, id, input.decision, input.note);
  }

  @Get('audit')
  @UseGuards(StaffGuard)
  audit(@Query() query: unknown) {
    const { chain, beforeSeq, limit } = parseBody(AuditQuery, query);
    parseBody(ChainParam, { chainId: chain });
    return this.log.auditEvents(chain, beforeSeq ?? null, limit);
  }

  @Post('audit/verify')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  verify(@Body() body: unknown) {
    return this.log.verifyChain(parseBody(ChainParam, body).chainId);
  }

  @Get('audit/staff')
  @UseGuards(StaffGuard)
  staffActions() {
    return this.log.staffActions(200);
  }
}
