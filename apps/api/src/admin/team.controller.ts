import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { parseBody } from '../common/parse-body.js';
import { StaffAuthService, STAFF_ROLES, type StaffMember } from './staff-auth.service.js';
import { CAN, CurrentStaff, Roles, StaffGuard } from './staff.guard.js';

const Login = z.object({
  email: z.string().trim().max(200),
  password: z.string().max(200),
  code: z.string().trim().max(6),
});
const NewStaff = z.object({ email: z.email(), fullName: z.string().trim().min(2).max(150), role: z.enum(STAFF_ROLES) });
const UpdateStaff = z
  .object({ role: z.enum(STAFF_ROLES), isActive: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Aucune modification demandée.');
const ChangePassword = z.object({ current: z.string().max(200), next: z.string().max(200) });

/** Session de l'équipe (mot de passe + 2FA) et gestion de ses comptes. */
@Controller('admin')
export class TeamController {
  constructor(private readonly auth: StaffAuthService) {}

  @Post('auth/login')
  @HttpCode(200)
  login(@Body() body: unknown) {
    const input = parseBody(Login, body);
    return this.auth.login(input.email, input.password, input.code);
  }

  @Get('me')
  @UseGuards(StaffGuard)
  me(@CurrentStaff() staff: StaffMember) {
    return staff;
  }

  @Post('me/password')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  changePassword(@CurrentStaff() staff: StaffMember, @Body() body: unknown) {
    const input = parseBody(ChangePassword, body);
    return this.auth.changePassword(staff, input.current, input.next);
  }

  @Get('staff')
  @UseGuards(StaffGuard)
  @Roles(...CAN.manageStaff)
  staff() {
    return this.auth.list();
  }

  @Post('staff')
  @UseGuards(StaffGuard)
  @Roles(...CAN.manageStaff)
  createStaff(@CurrentStaff() staff: StaffMember, @Body() body: unknown) {
    return this.auth.create(staff, parseBody(NewStaff, body));
  }

  @Post('staff/:id')
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @Roles(...CAN.manageStaff)
  updateStaff(@CurrentStaff() staff: StaffMember, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.auth.update(staff, id, parseBody(UpdateStaff, body));
  }
}
