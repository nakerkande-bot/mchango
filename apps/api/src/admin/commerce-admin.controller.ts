import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { CommerceAdminService } from './commerce-admin.service.js';
import type { StaffMember } from './staff-auth.service.js';
import { CAN, CurrentStaff, Roles, StaffGuard } from './staff.guard.js';

const Page = z.object({
  q: z.string().max(100).default(''),
  status: z.string().max(20).default(''),
  offerId: z.string().max(40).default(''),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
const NewZone = z.object({ city: z.string().trim().min(2).max(80), commune: z.string().trim().min(2).max(80) });
const ZoneActive = z.object({ active: z.boolean() });
const NewMerchant = z.object({
  name: z.string().trim().min(2).max(150),
  zoneId: z.uuid(),
  address: z.string().trim().min(3).max(300),
  phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/, 'Numéro au format international (+243…).'),
  commissionBps: z.number().int().min(0).max(1000).default(300),
});
const MerchantStatus = z.object({
  status: z.enum(['pending', 'active', 'suspended']),
  reason: z.string().max(500).default(''),
});
const Commission = z.object({ commissionBps: z.number().int().min(0).max(1000) });
const NewMember = z.object({
  phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/, 'Numéro au format international (+243…).'),
  role: z.enum(['owner', 'staff']).default('staff'),
});
const Reason = z.object({ reason: z.string().max(500).default('') });
const Month = z.object({ month: z.string().max(7).default('') });
const Settle = z.object({ status: z.enum(['paid', 'void']), note: z.string().max(500).default('') });
const Days = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });
const Search = z.object({ q: z.string().max(100).default('') });
const ExportQuery = z.object({
  kind: z.enum(['orders', 'pickups', 'invoices', 'offers']),
  month: z.string().max(7).default(''),
});

/** Commerce du back-office : boutiques, zones, offres, commandes, factures, rapport. */
@Controller('admin/commerce')
@UseGuards(StaffGuard)
export class CommerceAdminController {
  constructor(private readonly commerce: CommerceAdminService) {}

  @Get('dashboard')
  dashboard() {
    return this.commerce.dashboard();
  }

  @Get('report')
  report(@Query() query: unknown) {
    return this.commerce.report(parseBody(Days, query).days);
  }

  @Get('alerts')
  alerts() {
    return this.commerce.alerts();
  }

  @Get('search')
  search(@CurrentStaff() staff: StaffMember, @Query() query: unknown) {
    return this.commerce.search(staff, parseBody(Search, query).q);
  }

  // ---------- Zones ----------

  @Get('zones')
  zones() {
    return this.commerce.zones();
  }

  @Post('zones')
  @Roles(...CAN.manageCommerce)
  createZone(@CurrentStaff() staff: StaffMember, @Body() body: unknown) {
    const input = parseBody(NewZone, body);
    return this.commerce.createZone(staff, input.city, input.commune);
  }

  @Post('zones/:id/active')
  @HttpCode(200)
  @Roles(...CAN.manageCommerce)
  setZoneActive(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.commerce.setZoneActive(staff, id, parseBody(ZoneActive, body).active);
  }

  // ---------- Boutiques ----------

  @Get('merchants')
  merchants(@Query() query: unknown) {
    const { q, status, page } = parseBody(Page, query);
    return this.commerce.merchants(q, status, page);
  }

  @Post('merchants')
  @Roles(...CAN.manageCommerce)
  createMerchant(@CurrentStaff() staff: StaffMember, @Body() body: unknown) {
    return this.commerce.createMerchant(staff, parseBody(NewMerchant, body));
  }

  @Get('merchants/:id')
  merchant(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.commerce.merchant(staff, id);
  }

  @Post('merchants/:id/status')
  @HttpCode(200)
  @Roles(...CAN.manageCommerce)
  setMerchantStatus(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const input = parseBody(MerchantStatus, body);
    return this.commerce.setMerchantStatus(staff, id, input.status, input.reason);
  }

  @Post('merchants/:id/commission')
  @HttpCode(200)
  @Roles(...CAN.billMerchants)
  setCommission(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.commerce.setCommission(staff, id, parseBody(Commission, body).commissionBps);
  }

  @Post('merchants/:id/members')
  @Roles(...CAN.manageCommerce)
  addMember(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const input = parseBody(NewMember, body);
    return this.commerce.addMember(staff, id, input.phone, input.role);
  }

  @Post('merchants/:id/members/:memberId/remove')
  @HttpCode(200)
  @Roles(...CAN.manageCommerce)
  removeMember(
    @CurrentStaff() staff: StaffMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.commerce.removeMember(staff, id, memberId);
  }

  // ---------- Offres ----------

  @Get('offers')
  offers(@Query() query: unknown) {
    const { q, status, page } = parseBody(Page, query);
    return this.commerce.offers(q, status, page);
  }

  @Get('offers/:id')
  offer(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.commerce.offer(staff, id);
  }

  @Post('offers/:id/cancel')
  @HttpCode(200)
  @Roles(...CAN.manageCommerce)
  cancelOffer(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.commerce.cancelOffer(staff, id, parseBody(Reason, body).reason);
  }

  // ---------- Commandes ----------

  @Get('orders')
  orders(@CurrentStaff() staff: StaffMember, @Query() query: unknown) {
    const { q, status, offerId, page } = parseBody(Page, query);
    return this.commerce.orders(staff, q, status, offerId, page);
  }

  // ---------- Factures ----------

  @Get('invoices')
  invoices(@Query() query: unknown) {
    return this.commerce.invoices(parseBody(Month, query).month);
  }

  @Post('invoices/generate')
  @HttpCode(200)
  @Roles(...CAN.billMerchants)
  generate(@CurrentStaff() staff: StaffMember, @Body() body: unknown) {
    return this.commerce.generateInvoices(staff, parseBody(Month, body).month);
  }

  @Post('invoices/:id/settle')
  @HttpCode(200)
  @Roles(...CAN.billMerchants)
  settle(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const input = parseBody(Settle, body);
    return this.commerce.settleInvoice(staff, id, input.status, input.note);
  }

  // ---------- Exports ----------

  @Get('export')
  @Roles(...CAN.exportCommerce)
  async export(@CurrentStaff() staff: StaffMember, @Query() query: unknown, @Res({ passthrough: true }) res: Response) {
    const { kind, month } = parseBody(ExportQuery, query);
    const { filename, csv } = await this.commerce.exportCsv(staff, kind, month);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }
}
