import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FleetReportsController, LegacyFleetReportsController } from './fleet-reports.controller.js';
import { FleetReportsService } from './fleet-reports.service.js';

@Module({
  imports: [AuthModule],
  controllers: [FleetReportsController, LegacyFleetReportsController],
  providers: [FleetReportsService],
})
export class FleetReportsModule {}
