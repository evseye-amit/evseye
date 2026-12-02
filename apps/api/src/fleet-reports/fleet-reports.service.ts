import { Injectable } from '@nestjs/common';
import { VehicleExchangeStatus } from '@prisma/client';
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
    const requestWhere = {
      clientId,
      submissionRequired: true,
      status: { notIn: ['CANCELLED', 'REJECTED'] },
    };
    const exchangeRequestWhere = {
      clientId,
      submissionRequired: true,
      status: { notIn: [VehicleExchangeStatus.CANCELLED, VehicleExchangeStatus.REJECTED] },
    };
    const [inspections, submissions, returnRequests, exchangeRequests] = await Promise.all([
      this.prisma.inspection.findMany({
        where: { clientId, type: 'POST_DEALLOCATION', ...dateWindow(window, 'createdAt') },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, status: true, completedBy: true, completedAt: true,
          safeForReuse: true, createdAt: true, updatedAt: true,
          allocation: { select: { fleet: { select: { fleetCode: true, vehicleNumber: true } }, rider: { select: { name: true, mobile: true } } } },
          vehicleSubmission: {
            select: {
              id: true, status: true, mechanicChecksComplete: true, confirmedAt: true,
              reports: { select: { mechanicName: true, summary: true, fleetStatus: true, safeForReuse: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
            },
          },
        },
      }),
      this.prisma.vehicleSubmission.findMany({
        where: { clientId, ...dateWindow(window, 'createdAt') },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, status: true, mechanicChecksComplete: true, confirmedAt: true, createdAt: true, updatedAt: true,
          allocation: { select: { fleet: { select: { fleetCode: true, vehicleNumber: true } }, rider: { select: { name: true, mobile: true } } } },
          inspection: { select: { type: true, status: true, completedBy: true, completedAt: true, safeForReuse: true } },
          reports: { select: { mechanicName: true, summary: true, fleetStatus: true, safeForReuse: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      this.prisma.rentalTerminationRequest.findMany({
        where: requestWhere,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, status: true, createdAt: true, updatedAt: true,
          riderId: true, allocation: { select: { fleetId: true } },
          vehicleSubmission: { select: { id: true, fleetId: true, status: true, mechanicChecksComplete: true, confirmedAt: true, createdAt: true, allocation: { select: { fleet: { select: { fleetCode: true, vehicleNumber: true } }, rider: { select: { name: true, mobile: true } } } }, inspection: { select: { type: true, status: true, completedBy: true, completedAt: true, safeForReuse: true } }, reports: { select: { mechanicName: true, summary: true, fleetStatus: true, safeForReuse: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 } } },
        },
      }),
      this.prisma.vehicleExchangeRequest.findMany({
        where: exchangeRequestWhere,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, status: true, createdAt: true, updatedAt: true, oldVehicleId: true,
          riderId: true,
        },
      }),
    ]);
    const exchangeIds = exchangeRequests.map((row) => row.id);
    const requestRiderIds = [...new Set([...returnRequests, ...exchangeRequests].map((row) => row.riderId))];
    const exchangeFleetIds = [...new Set(exchangeRequests.map((row) => row.oldVehicleId))];
    const [requestRiders, exchangeFleets, exchangeSubmissions] = await Promise.all([
      requestRiderIds.length ? this.prisma.rider.findMany({ where: { clientId, id: { in: requestRiderIds } }, select: { id: true, name: true, mobile: true } }) : [],
      exchangeFleetIds.length ? this.prisma.fleet.findMany({ where: { clientId, id: { in: exchangeFleetIds } }, select: { id: true, fleetCode: true, vehicleNumber: true } }) : [],
      exchangeIds.length ? this.prisma.vehicleSubmission.findMany({ where: { clientId, exchangeRequestId: { in: exchangeIds }, ...dateWindow(window, 'createdAt') }, orderBy: { createdAt: 'desc' }, select: { id: true, exchangeRequestId: true, fleetId: true, status: true, mechanicChecksComplete: true, confirmedAt: true, createdAt: true, updatedAt: true, allocation: { select: { fleet: { select: { fleetCode: true, vehicleNumber: true } }, rider: { select: { name: true, mobile: true } } } }, inspection: { select: { type: true, status: true, completedBy: true, completedAt: true, safeForReuse: true } }, reports: { select: { mechanicName: true, summary: true, fleetStatus: true, safeForReuse: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 } } }) : [],
    ]);
    const ridersById = new Map(requestRiders.map((rider) => [rider.id, rider]));
    const fleetsById = new Map(exchangeFleets.map((fleet) => [fleet.id, fleet]));
    const exchangeSubmissionsByRequestId = new Map(exchangeSubmissions.map((submission) => [submission.exchangeRequestId, submission]));
    const seenSubmissionIds = new Set<string>();
    const inspectionRows = inspections.map((row) => ({
      id: row.vehicleSubmission?.id ?? row.id,
      status: row.vehicleSubmission?.status ?? row.status,
      mechanicChecksComplete: row.vehicleSubmission?.mechanicChecksComplete ?? row.status === 'COMPLETED',
      confirmedAt: row.vehicleSubmission?.confirmedAt ?? row.completedAt,
      createdAt: row.vehicleSubmission?.id ? row.vehicleSubmission.confirmedAt ?? row.createdAt : row.createdAt,
      updatedAt: row.updatedAt,
      allocation: row.allocation,
      inspection: { type: 'POST_DEALLOCATION', status: row.status, completedBy: row.completedBy, completedAt: row.completedAt, safeForReuse: row.safeForReuse },
      reports: row.vehicleSubmission?.reports ?? [],
    }));
    for (const row of inspectionRows) seenSubmissionIds.add(row.id);
    const submissionOnlyRows = submissions.filter((row) => !seenSubmissionIds.has(row.id)).map((row) => ({
        id: row.id, status: row.status, mechanicChecksComplete: row.mechanicChecksComplete,
        confirmedAt: row.confirmedAt, createdAt: row.createdAt, updatedAt: row.updatedAt,
        allocation: row.allocation, inspection: row.inspection, reports: row.reports,
      }));
    for (const row of submissionOnlyRows) seenSubmissionIds.add(row.id);
    const requestRows = [
      ...returnRequests.map((row) => ({
        id: row.vehicleSubmission?.id ?? row.id,
        requestId: row.id,
        requestType: 'RETURN',
        status: row.vehicleSubmission?.status ?? row.status,
        mechanicChecksComplete: row.vehicleSubmission?.mechanicChecksComplete ?? false,
        confirmedAt: row.vehicleSubmission?.confirmedAt ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        allocation: { fleet: row.vehicleSubmission?.allocation.fleet ?? null, rider: row.vehicleSubmission?.allocation.rider ?? ridersById.get(row.riderId) ?? null },
        inspection: row.vehicleSubmission?.inspection ?? null,
        reports: row.vehicleSubmission?.reports ?? [],
      })),
      ...exchangeRequests.map((row) => ({
        id: exchangeSubmissionsByRequestId.get(row.id)?.id ?? row.id,
        requestId: row.id,
        requestType: 'EXCHANGE',
        status: exchangeSubmissionsByRequestId.get(row.id)?.status ?? row.status,
        mechanicChecksComplete: exchangeSubmissionsByRequestId.get(row.id)?.mechanicChecksComplete ?? false,
        confirmedAt: exchangeSubmissionsByRequestId.get(row.id)?.confirmedAt ?? null,
        createdAt: exchangeSubmissionsByRequestId.get(row.id)?.createdAt ?? row.createdAt,
        updatedAt: exchangeSubmissionsByRequestId.get(row.id)?.updatedAt ?? row.updatedAt,
        allocation: { fleet: exchangeSubmissionsByRequestId.get(row.id)?.allocation.fleet ?? fleetsById.get(exchangeSubmissionsByRequestId.get(row.id)?.fleetId ?? row.oldVehicleId) ?? null, rider: exchangeSubmissionsByRequestId.get(row.id)?.allocation.rider ?? ridersById.get(row.riderId) ?? null },
        inspection: exchangeSubmissionsByRequestId.get(row.id)?.inspection ?? null,
        reports: exchangeSubmissionsByRequestId.get(row.id)?.reports ?? [],
      })),
    ].filter((row) => !seenSubmissionIds.has(row.id));
    const from = window.from ? new Date(`${window.from}T00:00:00.000Z`) : undefined;
    const to = window.to ? new Date(`${window.to}T00:00:00.000Z`) : undefined;
    return [...inspectionRows, ...submissionOnlyRows, ...requestRows]
      .filter((row) => (!from || row.createdAt >= from) && (!to || row.createdAt < to))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}
