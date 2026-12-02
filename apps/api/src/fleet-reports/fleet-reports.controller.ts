import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AccessTokenGuard } from '../auth/guards/access-token.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthUser } from '../auth/interfaces/auth-user.interface.js';
import { ClientContextService } from '../auth/client-context.service.js';
import { FleetReportsService } from './fleet-reports.service.js';

@Controller('client/fleet-reports')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.CLIENT_ADMIN)
export class FleetReportsController {
  constructor(private readonly reports: FleetReportsService, private readonly clients: ClientContextService) {}

  @Get('all-fleet') async allFleet(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return { data: await this.reports.allFleet(this.clients.requireClientId(user), { from, to }) };
  }

  @Get('allocation') async allocation(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return { data: await this.reports.allocation(this.clients.requireClientId(user), { from, to }) };
  }

  @Get('submission') async submission(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return { data: await this.reports.submission(this.clients.requireClientId(user), { from, to }) };
  }
}

// Compatibility route for older client-operation bundles that request the
// report collection directly instead of using the named report endpoints.
@Controller('fleet-reports')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.CLIENT_ADMIN)
export class LegacyFleetReportsController {
  constructor(private readonly reports: FleetReportsService, private readonly clients: ClientContextService) {}

  @Get()
  async allFleet(@CurrentUser() user: AuthUser, @Query('page') page = '1', @Query('pageSize') pageSize = '100', @Query('from') from?: string, @Query('to') to?: string) {
    const currentPage = Math.max(Number.parseInt(page, 10) || 1, 1);
    const size = Math.min(Math.max(Number.parseInt(pageSize, 10) || 100, 1), 10000);
    const rows = await this.reports.allFleet(this.clients.requireClientId(user), { from, to });
    const start = (currentPage - 1) * size;
    return {
      data: {
        items: rows.slice(start, start + size),
        meta: { page: currentPage, pageSize: size, total: rows.length },
      },
    };
  }
}
