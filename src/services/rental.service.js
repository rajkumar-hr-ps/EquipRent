import mongoose from 'mongoose';
import { Rental, RENTAL_STATUS } from '../models/Rental.js';
import { Equipment } from '../models/Equipment.js';
import { MaintenanceRecord, MAINTENANCE_STATUS } from '../models/MaintenanceRecord.js';
import { Coupon } from '../models/Coupon.js';
import { Payment, PAYMENT_STATUS, PAYMENT_TYPE } from '../models/Payment.js';
import { AppError, BadRequestError, NotFoundError, ConflictError } from '../utils/AppError.js';
import * as couponService from './coupon.service.js';
import * as cacheService from './cache.service.js';
import { paymentQueue } from '../jobs/queue.js';
import { DAY_MS } from '../utils/helpers.js';

// Bug 1 SOLUTION: Tiered pricing — weekly rate for full weeks, daily rate for remaining
export function calculateBaseCost(rental) {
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

export function calculateEstimatedCost(days, dailyRate, weeklyRate) {
  if (days < 1) return 0;

  if (days >= 7) {
    const fullWeeks = Math.floor(days / 7);
    const remainingDays = days % 7;
    return fullWeeks * weeklyRate + remainingDays * dailyRate;
  }

  return days * dailyRate;
}

export function calculateLateFee(rental) {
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
export async function createRental(userId, data) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const equipment = await Equipment.findOneActive({ _id: data.equipment_id }).session(session);
    if (!equipment) throw new NotFoundError('Equipment not found');

    const startDate = new Date(data.start_date);
    const deliveryDate = new Date(data.delivery_date);
    const endDate = new Date(data.end_date);

    if (endDate <= deliveryDate) {
      throw new BadRequestError('end_date must be after delivery_date');
    }

    // Count within transaction — reads are isolated from concurrent writes
    const rentedUnits = await Rental.countDocuments({
      equipment_id: data.equipment_id,
      status: { $in: [RENTAL_STATUS.PENDING, RENTAL_STATUS.ACTIVE] },
      delivery_date: { $lt: endDate },
      end_date: { $gt: deliveryDate },
      deleted_at: null,
    }).session(session);

    const maintenanceAgg = await MaintenanceRecord.aggregate([
      {
        $match: {
          equipment_id: equipment._id,
          status: { $in: [MAINTENANCE_STATUS.SCHEDULED, MAINTENANCE_STATUS.IN_PROGRESS] },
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
      throw new ConflictError('Equipment is not available for the requested period');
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
          status: RENTAL_STATUS.PENDING,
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
      type: PAYMENT_TYPE.DEPOSIT,
    });

    return rental;
  } catch (error) {
    await session.abortTransaction();
    if (error instanceof AppError) throw error;
    if (error.code === 112) {
      throw new ConflictError('Booking conflict — please try again');
    }
    throw error;
  } finally {
    session.endSession();
  }
}

export async function getUserRentals(userId) {
  const rentals = await Rental.findActive({ user_id: userId });
  return rentals;
}

export async function getRentalById(rentalId) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new NotFoundError('Rental not found');
  return rental;
}

export async function returnRental(rentalId, data) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new NotFoundError('Rental not found');

  if (rental.status !== RENTAL_STATUS.ACTIVE && rental.status !== RENTAL_STATUS.OVERDUE) {
    throw new BadRequestError('Only active or overdue rentals can be returned');
  }

  if (!data.actual_return_date) {
    throw new BadRequestError('actual_return_date is required');
  }

  rental.actual_return_date = new Date(data.actual_return_date);

  const baseCost = calculateBaseCost(rental);
  const lateFee = calculateLateFee(rental);

  rental.total_cost = baseCost - rental.discount_amount + lateFee;
  rental.late_fee = lateFee;
  rental.status = RENTAL_STATUS.COMPLETED;
  await rental.save();

  // Bug 5 SOLUTION: Invalidate cache after mutation
  await cacheService.invalidateEquipmentCache();

  return rental;
}

// Bug 10 SOLUTION: Full side-effect rollback on cancellation
export async function cancelRental(rentalId) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new NotFoundError('Rental not found');

  if (rental.status !== RENTAL_STATUS.PENDING) {
    throw new BadRequestError('Only pending rentals can be cancelled');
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
    status: { $in: [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.PROCESSING] },
    deleted_at: null,
  });

  for (const payment of pendingPayments) {
    payment.status = PAYMENT_STATUS.CANCELLED;
    await payment.save();
  }

  // 3. If deposit was already completed, create refund
  const completedDeposit = await Payment.findOne({
    rental_id: rentalId,
    type: PAYMENT_TYPE.DEPOSIT,
    status: PAYMENT_STATUS.COMPLETED,
    deleted_at: null,
  });

  if (completedDeposit) {
    await Payment.create({
      rental_id: rentalId,
      amount: completedDeposit.amount,
      type: PAYMENT_TYPE.REFUND,
      status: PAYMENT_STATUS.PENDING,
      idempotency_key: `${rentalId}_refund_cancel`,
    });
  }

  // 4. Update status only — do NOT set deleted_at
  rental.status = RENTAL_STATUS.CANCELLED;
  await rental.save();

  // 5. Invalidate equipment cache — availability changed
  await cacheService.invalidateEquipmentCache();

  return rental;
}
