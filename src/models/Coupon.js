import mongoose from 'mongoose';
import { softDeletePlugin } from '../utils/softDelete.plugin.js';

export const COUPON_DISCOUNT_TYPE = {
  PERCENTAGE: 'percentage',
  FIXED: 'fixed',
};
export const COUPON_DISCOUNT_TYPES = Object.values(COUPON_DISCOUNT_TYPE);

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    discount_type: {
      type: String,
      required: true,
      enum: COUPON_DISCOUNT_TYPES,
    },
    discount_value: {
      type: Number,
      required: true,
      min: 0,
    },
    max_uses: {
      type: Number,
      required: true,
      min: 1,
    },
    current_uses: {
      type: Number,
      default: 0,
    },
    valid_from: {
      type: Date,
      required: true,
    },
    valid_to: {
      type: Date,
      required: true,
    },
    min_rental_days: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

couponSchema.plugin(softDeletePlugin);

export const Coupon = mongoose.model('Coupon', couponSchema);
