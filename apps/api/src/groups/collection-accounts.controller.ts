import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AccessGuard, CurrentAuth } from '../auth/access.guard.js';
import type { AccessTokenClaims } from '../auth/auth.service.js';
import { normalizeDrcPhone } from '../auth/phone.js';
import { parseBody } from '../common/parse-body.js';
import { CollectionAccountsService } from './collection-accounts.service.js';

const CollectionAccount = z.object({
  operator: z.enum(['mpesa', 'airtel', 'orange', 'other']),
  phone: z
    .string()
    .max(25)
    .transform((value, ctx) => {
      const phone = normalizeDrcPhone(value);
      if (!phone) ctx.addIssue({ code: 'custom', message: 'Numéro Mobile Money invalide.' });
      return phone ?? z.NEVER;
    }),
  holderName: z.string().trim().min(2).max(150),
});

/** Un numéro, ou deux sur deux opérateurs différents. */
export const CollectionAccounts = z
  .array(CollectionAccount)
  .min(1)
  .max(2)
  .refine((a) => new Set(a.map((x) => x.operator)).size === a.length, 'Les deux numéros doivent être de deux opérateurs différents.')
  .refine((a) => new Set(a.map((x) => x.phone)).size === a.length, 'Les deux numéros doivent être différents.');

const Decision = z.object({ decision: z.enum(['accept', 'refuse']) });

const actorOf = (auth: AccessTokenClaims) => ({ type: 'user' as const, id: auth.sub, deviceId: auth.did });

/** Numéro de collecte perdu, et son remplacement (spec/president-collecteur.md). */
@Controller()
@UseGuards(AccessGuard)
export class CollectionAccountsController {
  constructor(private readonly accounts: CollectionAccountsService) {}

  @Post('groups/:id/collection-accounts/:accountId/lost')
  @HttpCode(200)
  lose(
    @CurrentAuth() auth: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) groupId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ) {
    return this.accounts.lose(actorOf(auth), groupId, accountId);
  }

  @Post('groups/:id/collection-account-proposals')
  propose(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) groupId: string, @Body() body: unknown) {
    return this.accounts.propose(actorOf(auth), groupId, parseBody(CollectionAccount, body));
  }

  @Post('collection-account-proposals/:id/decisions')
  @HttpCode(200)
  decide(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.accounts.decide(actorOf(auth), id, parseBody(Decision, body).decision);
  }
}
