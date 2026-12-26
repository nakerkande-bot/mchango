import { Module } from '@nestjs/common';
import { ProfileModule } from '../profile/profile.module.js';
import { JwtModule } from '@nestjs/jwt';
import { AuthModule } from '../auth/auth.module.js';
import { AuditLogService } from './audit-log.service.js';
import { CommerceAdminController } from './commerce-admin.controller.js';
import { CommercePartnersService } from './commerce-partners.service.js';
import { CommerceSalesService } from './commerce-sales.service.js';
import { CommerceBillingService } from './commerce-billing.service.js';
import { CommerceInsightsService } from './commerce-insights.service.js';
import { CommerceExportsService } from './commerce-exports.service.js';
import { DashboardService } from './dashboard.service.js';
import { DisputesService } from './disputes.service.js';
import { ExportsService } from './exports.service.js';
import { FraudAlertsService } from './fraud-alerts.service.js';
import { MembersController } from './members.controller.js';
import { MembersService } from './members.service.js';
import { OversightController } from './oversight.controller.js';
import { SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';
import { TeamController } from './team.controller.js';
import { TontinesController } from './tontines.controller.js';
import { TontinesService } from './tontines.service.js';
import { MemberRemovalService } from './member-removal.service.js';
import { StaffAuthService } from './staff-auth.service.js';
import { StaffGuard } from './staff.guard.js';

/** Back-office de l'équipe (les jetons de l'équipe ont leur propre secret, STAFF_JWT_SECRET). */
@Module({
  imports: [ProfileModule, JwtModule.register({}), AuthModule],
  controllers: [
    TeamController,
    SupportController,
    MembersController,
    TontinesController,
    OversightController,
    CommerceAdminController,
  ],
  providers: [
    AuditLogService,
    CommerceBillingService,
    CommerceExportsService,
    CommerceInsightsService,
    CommercePartnersService,
    CommerceSalesService,
    DashboardService,
    DisputesService,
    ExportsService,
    FraudAlertsService,
    MemberRemovalService,
    MembersService,
    StaffAuthService,
    StaffGuard,
    SupportService,
    TontinesService,
  ],
  exports: [StaffAuthService],
})
export class AdminModule {}
