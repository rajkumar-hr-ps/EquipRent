import Equipment from '../models/Equipment.js';
import Rental from '../models/Rental.js';
import MaintenanceRecord from '../models/MaintenanceRecord.js';
import AppError from '../utils/AppError.js';

// Bug 6 SOLUTION: Full validation — date checks, capacity checks, overlap detection
async function scheduleMaintenance(equipmentId, data) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) throw new AppError('Equipment not found', 404);

  const startDate = new Date(data.start_date);
  const endDate = new Date(data.end_date);

  if (endDate <= startDate) {
    throw new AppError('end_date must be after start_date', 400);
  }

  if (!data.units_affected || data.units_affected < 1 || data.units_affected > equipment.total_quantity) {
    throw new AppError(
      `units_affected must be between 1 and ${equipment.total_quantity}`,
      400
    );
  }

  // Count units already in maintenance during this period
  const maintenanceAgg = await MaintenanceRecord.aggregate([
    {
      $match: {
        equipment_id: equipment._id,
        status: { $in: ['scheduled', 'in_progress'] },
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
    status: { $in: ['pending', 'active'] },
    delivery_date: { $lt: endDate },
    end_date: { $gt: startDate },
  });

  const totalCommitted = unitsInMaintenance + rentedUnits + data.units_affected;
  if (totalCommitted > equipment.total_quantity) {
    const available = equipment.total_quantity - unitsInMaintenance - rentedUnits;
    throw new AppError(
      `Only ${Math.max(0, available)} units available for maintenance in this period`,
      400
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
    status: 'scheduled',
  });

  return record;
}

async function getMaintenanceRecords(equipmentId) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) throw new AppError('Equipment not found', 404);

  const records = await MaintenanceRecord.findActive({ equipment_id: equipmentId });
  return records;
}

async function completeMaintenance(maintenanceId) {
  const record = await MaintenanceRecord.findOneActive({ _id: maintenanceId });
  if (!record) throw new AppError('Maintenance record not found', 404);

  if (record.status === 'completed') {
    throw new AppError('Maintenance already completed', 400);
  }

  record.status = 'completed';
  await record.save();
  return record;
}

export default { scheduleMaintenance, getMaintenanceRecords, completeMaintenance };
