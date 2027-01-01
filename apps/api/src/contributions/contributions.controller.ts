import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AccessGuard, CurrentAuth } from '../auth/access.guard.js';
import type { AccessTokenClaims } from '../auth/auth.service.js';
import { parseBody } from '../common/parse-body.js';
import { ApprovalsService } from './approvals.service.js';
import { CarnetService } from './carnet.service.js';
import { CyclesService } from './cycles.service.js';
import { ReceiptsService } from './receipts.service.js';
import { ContributionsService } from './contributions.service.js';
import { PaymentReportsService } from './payment-reports.service.js';
import { PresidentFeesService } from './president-fees.service.js';
import { RemittanceReceiptsService } from './remittance-receipts.service.js';
import { RemittancesService } from './remittances.service.js';

const Declare = z.object({
  method: z.enum(['mpesa', 'airtel', 'orange', 'cash', 'other']),
  txReference: z.string().max(40).optional(),
  amountMinor: z.number().int().positive(),
  witnessMembershipId: z.uuid().optional(),
  payerMembershipId: z.uuid().optional(),
  collectionAccountId: z.uuid().optional(),
  offlineId: z.uuid(),
  smsCheck: z
    .object({
      pasted: z.boolean(),
      format: z.enum(['airtel', 'reference', 'generic']).optional(),
      amountMatches: z.boolean().optional(),
    })
    .optional(),
});

const Decide = z.object({
  decision: z.enum(['confirm', 'witness', 'validate', 'dispute']),
  note: z.string().max(500).optional(),
  riskAcknowledged: z.boolean().optional(),
  receivedTxReference: z.string().max(40).optional(),
});

/** Part du président, ou remise au bénéficiaire : le montant vient du règlement, pas de l'app. */
const DeclareFixed = z.object({
  method: z.enum(['mpesa', 'airtel', 'orange', 'cash', 'other']),
  txReference: z.string().max(40).optional(),
  offlineId: z.uuid(),
});

const Report = z.object({ note: z.string().trim().min(1, 'Expliquez le problème.').max(500) });

/** Réponse à la part du président, ou à une remise. */
const DecideFixed = z.object({
  decision: z.enum(['confirm', 'dispute']),
  note: z.string().max(500).optional(),
});

const actorOf = (auth: AccessTokenClaims) => ({ type: 'user' as const, id: auth.sub, deviceId: auth.did });

@Controller()
@UseGuards(AccessGuard)
export class ContributionsController {
  constructor(
    private readonly contributions: ContributionsService,
    private readonly cycles: CyclesService,
    private readonly receipts: ReceiptsService,
    private readonly carnets: CarnetService,
    private readonly presidentFees: PresidentFeesService,
    private readonly approvals: ApprovalsService,
    private readonly remittances: RemittancesService,
    private readonly remittanceReceipts: RemittanceReceiptsService,
    private readonly reports: PaymentReportsService,
  ) {}

  /** Le président qui collecte déclare avoir remis la somme (spec/president-collecteur.md). */
  @Post('groups/:id/cycles/:number/remittance')
  declareRemittance(
    @CurrentAuth() auth: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) groupId: string,
    @Param('number', ParseIntPipe) cycleNumber: number,
    @Body() body: unknown,
  ) {
    return this.remittances.declare(actorOf(auth), groupId, cycleNumber, parseBody(DeclareFixed, body));
  }

  /** Le bénéficiaire confirme avoir reçu la somme, ou conteste. */
  @Post('remittances/:id/decisions')
  @HttpCode(200)
  decideRemittance(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.remittances.decide(actorOf(auth), id, parseBody(DecideFixed, body));
  }

  @Get('remittances/:id/receipt')
  remittanceReceipt(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.remittanceReceipts.receipt(auth.sub, id);
  }

  /** Le président ne répond pas depuis 48 h : le payeur signale son paiement. */
  @Post('contributions/:id/report')
  @HttpCode(200)
  report(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.reports.report(actorOf(auth), id, parseBody(Report, body).note);
  }

  /** Le bénéficiaire déclare avoir payé la part du président (spec/president-fee.md). */
  @Post('groups/:id/cycles/:number/president-fee')
  declareFee(
    @CurrentAuth() auth: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) groupId: string,
    @Param('number', ParseIntPipe) cycleNumber: number,
    @Body() body: unknown,
  ) {
    return this.presidentFees.declare(actorOf(auth), groupId, cycleNumber, parseBody(DeclareFixed, body));
  }

  /** Le président confirme avoir reçu sa part, ou signale un problème. */
  @Post('president-fees/:id/decisions')
  @HttpCode(200)
  decideFee(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.presidentFees.decide(actorOf(auth), id, parseBody(DecideFixed, body));
  }

  @Get('me/carnet')
  carnet(@CurrentAuth() auth: AccessTokenClaims) {
    return this.carnets.carnet(auth.sub);
  }

  /** Menu « À vérifier » : les paiements qui attendent ma réponse, toutes tontines confondues. */
  @Get('me/payments-to-verify')
  paymentsToVerify(@CurrentAuth() auth: AccessTokenClaims) {
    return this.approvals.mine(auth.sub);
  }

  @Get('groups/:id/cycles')
  board(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) groupId: string) {
    return this.cycles.board(auth.sub, groupId);
  }

  /** Président : les paiements déclarés, pas encore confirmés. */
  @Get('groups/:id/payments-to-confirm')
  paymentsToConfirm(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) groupId: string) {
    return this.approvals.pending(auth.sub, groupId);
  }

  @Get('groups/:id/cycles/:number')
  cycle(
    @CurrentAuth() auth: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) groupId: string,
    @Param('number', ParseIntPipe) cycleNumber: number,
  ) {
    return this.cycles.cycle(auth.sub, groupId, cycleNumber);
  }

  @Post('groups/:id/cycles/:number/contributions')
  declare(
    @CurrentAuth() auth: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) groupId: string,
    @Param('number', ParseIntPipe) cycleNumber: number,
    @Body() body: unknown,
  ) {
    return this.contributions.declare(actorOf(auth), groupId, cycleNumber, parseBody(Declare, body));
  }

  @Get('contributions/:id/receipt')
  receipt(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) contributionId: string) {
    return this.receipts.receipt(auth.sub, contributionId);
  }

  @Post('contributions/:id/decisions')
  @HttpCode(200)
  decide(
    @CurrentAuth() auth: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) contributionId: string,
    @Body() body: unknown,
  ) {
    return this.contributions.decide(actorOf(auth), contributionId, parseBody(Decide, body));
  }
}
