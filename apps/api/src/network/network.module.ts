import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ScoresModule } from '../scores/scores.module.js';
import { NetworkController } from './network.controller.js';
import { NetworkService } from './network.service.js';
import { OffersBetweenTontines } from './offers.service.js';
import { RecommendationsService } from './recommendations.service.js';

@Module({
  imports: [AuthModule, ScoresModule],
  controllers: [NetworkController],
  providers: [NetworkService, OffersBetweenTontines, RecommendationsService],
})
export class NetworkModule {}
