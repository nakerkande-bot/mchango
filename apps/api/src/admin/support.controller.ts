import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { PinResetService } from '../auth/pin-reset.service.js';
import { CHAIN_ID } from './admin.schemas.js';
import type { StaffMember } from './staff-auth.service.js';
import { CAN, CurrentStaff, Roles, StaffGuard } from './staff.guard.js';
import { DashboardService } from './dashboard.service.js';
import { SupportService } from './support.service.js';
import { FraudAlertsService } from './fraud-alerts.service.js';
import { ExportsService } from './exports.service.js';

const IdentityCheck = z.object({ note: z.string().max(1000) });
const Note = z.object({
  body: z.string().max(2000),
  followUp: z.boolean().default(false),
  closes: z.uuid().nullable().default(null),
});
const ExportQuery = z.object({
  kind: z.enum(['disputes', 'late', 'audit']),
  chain: z.string().regex(CHAIN_ID, 'Chaîne inconnue.').default('staff'),
});

/** Travail quotidien : tableau de bord, « À traiter », alertes et exports. */
@Controller('admin')
export class SupportController {
  constructor(
    private readonly dashboards: DashboardService,
    private readonly support: SupportService,
    private readonly fraud: FraudAlertsService,
    private readonly exports: ExportsService,
    private readonly pinResets: PinResetService,
  ) {}

  @Get('dashboard')
  @UseGuards(StaffGuard)
  dashboard() {
    return this.dashboards.dashboard();
  }

  @Get('inbox')
  @UseGuards(StaffGuard)
  inbox(@CurrentStaff() staff: StaffMember) {
    return this.support.inbox(staff);
  }

  @Post('users/:id/unlock-pin')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.unlockPins)
  unlockPin(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.unlockPin(staff, id);
  }

  @Post('pin-resets/:id/approve')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.verifyIdentity)
  approvePinReset(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.pinResets.approveByStaff(staff.id, id, parseBody(IdentityCheck, body).note);
  }

  @Post('users/:id/notes')
  @UseGuards(StaffGuard)
  @Roles(...CAN.supportMembers)
  addNote(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const input = parseBody(Note, body);
    return this.support.addNote(staff, id, input.body, input.followUp, input.closes);
  }

  @Post('notifications/:id/resend')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.supportMembers)
  resendSms(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.resendSms(staff, id);
  }

  @Get('alerts')
  @UseGuards(StaffGuard)
  alerts(@CurrentStaff() staff: StaffMember) {
    return this.fraud.alerts(staff);
  }

  @Get('export')
  @UseGuards(StaffGuard)
  @Roles(...CAN.exportData)
  async export(@CurrentStaff() staff: StaffMember, @Query() query: unknown, @Res({ passthrough: true }) res: Response) {
    const { kind, chain } = parseBody(ExportQuery, query);
    const { filename, csv } = await this.exports.exportCsv(staff, kind, chain);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    return csv;
  }
}
