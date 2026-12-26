import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AccessGuard, CurrentAuth } from '../auth/access.guard.js';
import type { AccessTokenClaims } from '../auth/auth.service.js';
import { parseBody } from '../common/parse-body.js';
import { NetworkService } from './network.service.js';
import { OffersBetweenTontines } from './offers.service.js';
import { RecommendationsService } from './recommendations.service.js';

const Visibility = z.object({ visible: z.boolean() });
const RequestLink = z.object({ tontineId: z.uuid() });
const DecideLink = z.object({ decision: z.enum(['accept', 'decline', 'cancel', 'end']) });
const ProposeOffer = z.object({ offerId: z.uuid() });
const Recommend = z.object({ membershipId: z.uuid() });
const DecideRecommendation = z.object({ decision: z.enum(['agree', 'join', 'approve', 'decline']) });

const actorOf = (auth: AccessTokenClaims) => ({ type: 'user' as const, id: auth.sub, deviceId: auth.did });

/** Tontines connectées (spec/reseau.md). */
@Controller()
@UseGuards(AccessGuard)
export class NetworkController {
  constructor(
    private readonly network: NetworkService,
    private readonly offers: OffersBetweenTontines,
    private readonly recommendations: RecommendationsService,
  ) {}

  @Get('groups/:id/network')
  view(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.network.view(auth.sub, id);
  }

  @Put('groups/:id/network/visibility')
  setVisible(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.network.setVisible(actorOf(auth), id, parseBody(Visibility, body).visible);
  }

  @Get('groups/:id/network/tontines')
  directory(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.network.directory(auth.sub, id);
  }

  @Post('groups/:id/network/links')
  request(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.network.request(actorOf(auth), id, parseBody(RequestLink, body).tontineId);
  }

  @Post('network/links/:id/decision')
  @HttpCode(200)
  decide(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.network.decide(actorOf(auth), id, parseBody(DecideLink, body).decision);
  }

  @Post('network/links/:id/offers')
  propose(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.offers.propose(actorOf(auth), id, parseBody(ProposeOffer, body).offerId);
  }

  @Post('network/offers/:id/dismiss')
  @HttpCode(200)
  dismiss(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.offers.dismiss(actorOf(auth), id);
  }

  @Post('network/links/:id/recommendations')
  recommend(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.recommendations.recommend(actorOf(auth), id, parseBody(Recommend, body).membershipId);
  }

  @Get('me/recommendations')
  mine(@CurrentAuth() auth: AccessTokenClaims) {
    return this.recommendations.mine(auth.sub);
  }

  @Post('network/recommendations/:id/decision')
  @HttpCode(200)
  decideRecommendation(@CurrentAuth() auth: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.recommendations.decide(actorOf(auth), id, parseBody(DecideRecommendation, body).decision);
  }
}
