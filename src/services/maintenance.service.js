import { Equipment } from '../models/Equipment.js';
import { Rental, RENTAL_STATUS } from '../models/Rental.js';
import { MaintenanceRecord, MAINTENANCE_STATUS } from '../models/MaintenanceRecord.js';
import { BadRequestError, NotFoundError } from '../utils/AppError.js';

// Bug 6 SOLUTION: Full validation — date checks, capacity checks, overlap detection
export async function scheduleMaintenance(equipmentId, data) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) throw new NotFoundError('Equipment not found');

  const startDate = new Date(data.start_date);
  const endDate = new Date(data.end_date);

  if (endDate <= startDate) {
    throw new BadRequestError('end_date must be after start_date');
  }

  if (!data.units_affected || data.units_affected < 1 || data.units_affected > equipment.total_quantity) {
    throw new BadRequestError(
      `units_affected must be between 1 and ${equipment.total_quantity}`
    );
  }

  // Count units already in maintenance during this period
  const maintenanceAgg = await MaintenanceRecord.aggregate([
    {
      $match: {
        equipment_id: equipment._id,
        status: { $in: [MAINTENANCE_STATUS.SCHEDULED, MAINTENANCE_STATUS.IN_PROGRESS] },
        start_date: { $lt: endDate },
        end_date: { $gt: startDate },
        deleted_at: null,
      },
    },
    { $group: { _id: null, totalUnits: { $sum: '$units_affected' } } },
  ]);
  const unitsInMaintenance = maintenanceAgg[0]?.totalUnits || 0;

  // Count units rented during this period
  const rentedUnits = await Rental.countActive({
    equipment_id: equipmentId,
    status: { $in: [RENTAL_STATUS.PENDING, RENTAL_STATUS.ACTIVE] },
    delivery_date: { $lt: endDate },
    end_date: { $gt: startDate },
  });

  const totalCommitted = unitsInMaintenance + rentedUnits + data.units_affected;
  if (totalCommitted > equipment.total_quantity) {
    const available = equipment.total_quantity - unitsInMaintenance - rentedUnits;
    throw new BadRequestError(
      `Only ${Math.max(0, available)} units available for maintenance in this period`
    );
  }

  const record = await MaintenanceRecord.create({
    equipment_id: equipmentId,
    start_date: startDate,
    end_date: endDate,
    reason: data.reason,
    units_affected: data.units_affected,
    technician: data.technician,
    notes: data.notes,
    status: MAINTENANCE_STATUS.SCHEDULED,
  });

  return record;
}

export async function getMaintenanceRecords(equipmentId) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) throw new NotFoundError('Equipment not found');

  const records = await MaintenanceRecord.findActive({ equipment_id: equipmentId });
  return records;
}

export async function completeMaintenance(maintenanceId) {
  const record = await MaintenanceRecord.findOneActive({ _id: maintenanceId });
  if (!record) throw new NotFoundError('Maintenance record not found');

  if (record.status === MAINTENANCE_STATUS.COMPLETED) {
    throw new BadRequestError('Maintenance already completed');
  }

  record.status = MAINTENANCE_STATUS.COMPLETED;
  await record.save();
  return record;
}

