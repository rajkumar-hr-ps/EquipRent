import mongoose from 'mongoose';
import Rental from '../models/Rental.js';
import Equipment from '../models/Equipment.js';
import MaintenanceRecord from '../models/MaintenanceRecord.js';
import Coupon from '../models/Coupon.js';
import Payment from '../models/Payment.js';
import AppError from '../utils/AppError.js';
import couponService from './coupon.service.js';
import cacheService from './cache.service.js';
import { paymentQueue } from '../jobs/queue.js';
import { DAY_MS } from '../utils/helpers.js';

// Bug 1 SOLUTION: Tiered pricing — weekly rate for full weeks, daily rate for remaining
function calculateBaseCost(rental) {
  const days = Math.ceil(
    (rental.end_date - rental.delivery_date) / DAY_MS
  );

  if (days < 1) return 0;

  if (days >= 7) {
    const fullWeeks = Math.floor(days / 7);
    const remainingDays = days % 7;
    const weekCost = fullWeeks * rental.weekly_rate;
    const dayCost = remainingDays * rental.daily_rate;
    return weekCost + dayCost;
  }

  return days * rental.daily_rate;
}

function calculateEstimatedCost(days, dailyRate, weeklyRate) {
  if (days < 1) return 0;

  if (days >= 7) {
    const fullWeeks = Math.floor(days / 7);
    const remainingDays = days % 7;
    return fullWeeks * weeklyRate + remainingDays * dailyRate;
  }

  return days * dailyRate;
}

function calculateLateFee(rental) {
  if (!rental.actual_return_date) return 0;

  const rentalDays = Math.ceil(
    (rental.end_date - rental.delivery_date) / DAY_MS
  );
  const expectedReturn = new Date(
    rental.delivery_date.getTime() + rentalDays * DAY_MS
  );

  if (rental.actual_return_date <= expectedReturn) return 0;

  const lateDays = Math.ceil(
    (rental.actual_return_date - expectedReturn) / DAY_MS
  );

  return lateDays * rental.daily_rate * 1.5;
}

// Bug 8 SOLUTION: MongoDB transaction for atomic check-then-create
async function createRental(userId, data) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const equipment = await Equipment.findOneActive({ _id: data.equipment_id }).session(session);
    if (!equipment) throw new AppError('Equipment not found', 404);

    const startDate = new Date(data.start_date);
    const deliveryDate = new Date(data.delivery_date);
    const endDate = new Date(data.end_date);

    if (endDate <= deliveryDate) {
      throw new AppError('end_date must be after delivery_date', 400);
    }

    // Count within transaction — reads are isolated from concurrent writes
    const rentedUnits = await Rental.countDocuments({
      equipment_id: data.equipment_id,
      status: { $in: ['pending', 'active'] },
      delivery_date: { $lt: endDate },
      end_date: { $gt: deliveryDate },
      deleted_at: null,
    }).session(session);

    const maintenanceAgg = await MaintenanceRecord.aggregate([
      {
        $match: {
          equipment_id: equipment._id,
          status: { $in: ['scheduled', 'in_progress'] },
          start_date: { $lt: endDate },
          end_date: { $gt: deliveryDate },
          deleted_at: null,
        },
      },
      { $group: { _id: null, total: { $sum: '$units_affected' } } },
    ]).session(session);
    const maintenanceUnits = maintenanceAgg[0]?.total || 0;

    const available = equipment.total_quantity - rentedUnits - maintenanceUnits;
    if (available <= 0) {
      throw new AppError('Equipment is not available for the requested period', 409);
    }

    const rentalDays = Math.ceil((endDate - deliveryDate) / DAY_MS);
    const estimatedCost = calculateEstimatedCost(
      rentalDays, equipment.daily_rate, equipment.weekly_rate
    );

    let couponId = null;
    let discountAmount = 0;

    if (data.coupon_code) {
      const result = await couponService.validateAndApplyCoupon(
        data.coupon_code, rentalDays, estimatedCost
      );
      couponId = result.coupon._id;
      discountAmount = result.discount;
    }

    const [rental] = await Rental.create(
      [
        {
          user_id: userId,
          equipment_id: data.equipment_id,
          start_date: startDate,
          delivery_date: deliveryDate,
          end_date: endDate,
          status: 'pending',
          daily_rate: equipment.daily_rate,
          weekly_rate: equipment.weekly_rate,
          deposit_amount: estimatedCost * 0.2,
          coupon_id: couponId,
          discount_amount: discountAmount,
          notes: data.notes,
        },
      ],
      { session }
    );

    await session.commitTransaction();

    // Bug 5 SOLUTION: Invalidate cache after mutation
    await cacheService.invalidateEquipmentCache();

    // Queue deposit payment job
    await paymentQueue.add('deposit', {
      rentalId: rental._id.toString(),
      amount: rental.deposit_amount,
      type: 'deposit',
    });

    return rental;
  } catch (error) {
    await session.abortTransaction();
    if (error instanceof AppError) throw error;
    if (error.code === 112) {
      throw new AppError('Booking conflict — please try again', 409);
    }
    throw error;
  } finally {
    session.endSession();
  }
}

async function getUserRentals(userId) {
  const rentals = await Rental.findActive({ user_id: userId });
  return rentals;
}

async function getRentalById(rentalId) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new AppError('Rental not found', 404);
  return rental;
}

async function returnRental(rentalId, data) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new AppError('Rental not found', 404);

  if (rental.status !== 'active' && rental.status !== 'overdue') {
    throw new AppError('Only active or overdue rentals can be returned', 400);
  }

  if (!data.actual_return_date) {
    throw new AppError('actual_return_date is required', 400);
  }

  rental.actual_return_date = new Date(data.actual_return_date);

  const baseCost = calculateBaseCost(rental);
  const lateFee = calculateLateFee(rental);

  rental.total_cost = baseCost - rental.discount_amount + lateFee;
  rental.late_fee = lateFee;
  rental.status = 'completed';
  await rental.save();

  // Bug 5 SOLUTION: Invalidate cache after mutation
  await cacheService.invalidateEquipmentCache();

  return rental;
}

// Bug 10 SOLUTION: Full side-effect rollback on cancellation
async function cancelRental(rentalId) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new AppError('Rental not found', 404);

  if (rental.status !== 'pending') {
    throw new AppError('Only pending rentals can be cancelled', 400);
  }

  // 1. Rollback coupon usage if a coupon was applied
  if (rental.coupon_id) {
    await Coupon.findByIdAndUpdate(rental.coupon_id, {
      $inc: { current_uses: -1 },
    });
  }

  // 2. Cancel any pending/processing payments
  const pendingPayments = await Payment.find({
    rental_id: rentalId,
    status: { $in: ['pending', 'processing'] },
    deleted_at: null,
  });

  for (const payment of pendingPayments) {
    payment.status = 'cancelled';
    await payment.save();
  }

  // 3. If deposit was already completed, create refund
  const completedDeposit = await Payment.findOne({
    rental_id: rentalId,
    type: 'deposit',
    status: 'completed',
    deleted_at: null,
  });

  if (completedDeposit) {
    await Payment.create({
      rental_id: rentalId,
      amount: completedDeposit.amount,
      type: 'refund',
      status: 'pending',
      idempotency_key: `${rentalId}_refund_cancel`,
    });
  }

  // 4. Update status only — do NOT set deleted_at
  rental.status = 'cancelled';
  await rental.save();

  // 5. Invalidate equipment cache — availability changed
  await cacheService.invalidateEquipmentCache();

  return rental;
}

export default {
  createRental,
  getUserRentals,
  getRentalById,
  returnRental,
  cancelRental,
  calculateBaseCost,
  calculateEstimatedCost,
  calculateLateFee,
};
