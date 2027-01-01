import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ApprovalsService } from './approvals.service.js';
import { CarnetService } from './carnet.service.js';
import { ContributionsController } from './contributions.controller.js';
import { ContributionsService } from './contributions.service.js';
import { CyclesService } from './cycles.service.js';
import { PaymentReportsService } from './payment-reports.service.js';
import { PresidentFeesService } from './president-fees.service.js';
import { ReceiptsService } from './receipts.service.js';
import { RemittanceReceiptsService } from './remittance-receipts.service.js';
import { RemittancesService } from './remittances.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ContributionsController],
  providers: [
    ApprovalsService,
    CarnetService,
    ContributionsService,
    CyclesService,
    PaymentReportsService,
    PresidentFeesService,
    ReceiptsService,
    RemittanceReceiptsService,
    RemittancesService,
  ],
})
export class ContributionsModule {}
