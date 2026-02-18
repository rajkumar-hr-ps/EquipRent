import { Coupon, COUPON_DISCOUNT_TYPE } from '../models/Coupon.js';
import { BadRequestError } from '../utils/AppError.js';

export async function createCoupon(data) {
  const existing = await Coupon.findOne({ code: data.code.toUpperCase() });
  if (existing) {
    throw new BadRequestError('Coupon code already exists');
  }

  const coupon = await Coupon.create({
    ...data,
    code: data.code.toUpperCase(),
  });
  return coupon;
}

// Bug 4 SOLUTION: Full business rule validation + atomic usage tracking
export async function validateAndApplyCoupon(code, rentalDays, estimatedCost) {
  const now = new Date();
  const normalizedCode = code.toUpperCase().trim();

  // Atomic find + increment: only succeeds if ALL conditions are met
  const coupon = await Coupon.findOneAndUpdate(
    {
      code: normalizedCode,
      deleted_at: null,
      valid_from: { $lte: now },
      valid_to: { $gte: now },
      $expr: { $lt: ['$current_uses', '$max_uses'] },
    },
    { $inc: { current_uses: 1 } },
    { new: true }
  );

  if (!coupon) {
    // Determine specific rejection reason for user feedback
    const existing = await Coupon.findOneActive({ code: normalizedCode });
    if (!existing) throw new BadRequestError('Invalid coupon code');
    if (existing.valid_from > now) throw new BadRequestError('Coupon is not yet active');
    if (existing.valid_to < now) throw new BadRequestError('Coupon has expired');
    if (existing.current_uses >= existing.max_uses) {
      throw new BadRequestError('Coupon usage limit reached');
    }
    throw new BadRequestError('Coupon is not valid');
  }

  // Check minimum rental days (rollback usage if fails)
  if (rentalDays < coupon.min_rental_days) {
    await Coupon.findByIdAndUpdate(coupon._id, { $inc: { current_uses: -1 } });
    throw new BadRequestError(
      `Coupon requires minimum rental of ${coupon.min_rental_days} days`
    );
  }

  let discount = 0;
  if (coupon.discount_type === COUPON_DISCOUNT_TYPE.PERCENTAGE) {
    discount = Math.round(estimatedCost * (coupon.discount_value / 100) * 100) / 100;
  } else {
    discount = Math.min(coupon.discount_value, estimatedCost);
  }

  return { coupon, discount };
}

export async function validateCoupon(code) {
  const coupon = await Coupon.findOneActive({ code: code.toUpperCase() });
  if (!coupon) {
    throw new BadRequestError('Invalid coupon code');
  }

  const now = new Date();
  const isValid =
    coupon.valid_from <= now &&
    coupon.valid_to >= now &&
    coupon.current_uses < coupon.max_uses;

  return {
    valid: isValid,
    coupon,
  };
}

