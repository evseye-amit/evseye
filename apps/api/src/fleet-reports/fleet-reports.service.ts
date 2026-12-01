import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

type Window = { from?: string; to?: string };
const dateWindow = (window: Window, field: string) => {
  const value: Record<string, Date> = {};
  if (window.from) value.gte = new Date(`${window.from}T00:00:00.000Z`);
  if (window.to) value.lt = new Date(`${window.to}T00:00:00.000Z`);
  return Object.keys(value).length ? { [field]: value } : {};
};

@Injectable()
export class FleetReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async allFleet(clientId: string, window: Window) {
    return this.prisma.fleet.findMany({
      where: { clientId, deletedAt: null, ...dateWindow(window, 'createdAt') },
      orderBy: { fleetCode: 'asc' },
      select: { id: true, fleetCode: true, vehicleNumber: true, chassisNumber: true, modelName: true, status: true, ownershipType: true, createdAt: true, updatedAt: true, currentHub: { select: { name: true } }, homeHub: { select: { name: true } } },
    });
  }

  async allocation(clientId: string, window: Window) {
    return this.prisma.allocation.findMany({
      where: { clientId, ...dateWindow(window, 'createdAt') },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, allocatedAt: true, deallocatedAt: true, createdAt: true, updatedAt: true, fleet: { select: { fleetCode: true, vehicleNumber: true } }, rider: { select: { name: true, mobile: true } }, mobileDeployment: { select: { status: true, workPartnerName: true } } },
    });
  }

  async submission(clientId: string, window: Window) {
    return this.prisma.vehicleSubmission.findMany({
      where: { clientId, ...dateWindow(window, 'createdAt') },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, mechanicChecksComplete: true, confirmedAt: true, createdAt: true, updatedAt: true, allocation: { select: { fleet: { select: { fleetCode: true, vehicleNumber: true } }, rider: { select: { name: true, mobile: true } } } }, inspection: { select: { type: true, status: true, completedBy: true, completedAt: true, safeForReuse: true } }, reports: { select: { mechanicName: true, summary: true, fleetStatus: true, safeForReuse: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
    });
  }
}
