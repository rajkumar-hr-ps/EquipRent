import { Equipment } from '../models/Equipment.js';
import { Rental, RENTAL_STATUS } from '../models/Rental.js';
import { MaintenanceRecord, MAINTENANCE_STATUS } from '../models/MaintenanceRecord.js';

// Bug 2 SOLUTION: Properly subtracts rented + maintenance units for a date range
export async function getAvailableUnits(equipmentId, startDate = new Date(), endDate = null) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) return 0;

  const queryStart = new Date(startDate);
  const queryEnd = endDate
    ? new Date(endDate)
    : new Date(queryStart.getTime() + 24 * 60 * 60 * 1000);

  // Count units tied up in active/pending rentals overlapping the period
  const rentedUnits = await Rental.countActive({
    equipment_id: equipmentId,
    status: { $in: [RENTAL_STATUS.PENDING, RENTAL_STATUS.ACTIVE] },
    delivery_date: { $lt: queryEnd },
    end_date: { $gt: queryStart },
  });

  // Aggregate units in maintenance overlapping the period
  const maintenanceAgg = await MaintenanceRecord.aggregate([
    {
      $match: {
        equipment_id: equipment._id,
        status: { $in: [MAINTENANCE_STATUS.SCHEDULED, MAINTENANCE_STATUS.IN_PROGRESS] },
        start_date: { $lt: queryEnd },
        end_date: { $gt: queryStart },
        deleted_at: null,
      },
    },
    { $group: { _id: null, total: { $sum: '$units_affected' } } },
  ]);
  const maintenanceUnits = maintenanceAgg[0]?.total || 0;

  return Math.max(0, equipment.total_quantity - rentedUnits - maintenanceUnits);
}

