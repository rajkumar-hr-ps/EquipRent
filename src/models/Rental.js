import mongoose from 'mongoose';
import { softDeletePlugin } from '../utils/softDelete.plugin.js';

export const RENTAL_STATUS = {
  PENDING: 'pending',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  OVERDUE: 'overdue',
  CANCELLED: 'cancelled',
};
export const RENTAL_STATUSES = Object.values(RENTAL_STATUS);

const rentalSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    equipment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Equipment',
      required: true,
    },
    start_date: {
      type: Date,
      required: true,
    },
    delivery_date: {
      type: Date,
      required: true,
    },
    end_date: {
      type: Date,
      required: true,
    },
    actual_return_date: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: RENTAL_STATUSES,
      default: RENTAL_STATUS.PENDING,
    },
    daily_rate: {
      type: Number,
      required: true,
    },
    weekly_rate: {
      type: Number,
    },
    total_cost: {
      type: Number,
      default: 0,
    },
    late_fee: {
      type: Number,
      default: 0,
    },
    deposit_amount: {
      type: Number,
      required: true,
    },
    coupon_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Coupon',
      default: null,
    },
    discount_amount: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      maxlength: 500,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

rentalSchema.index({ user_id: 1, status: 1 });
rentalSchema.index({ equipment_id: 1, status: 1 });
rentalSchema.index({ equipment_id: 1, delivery_date: 1, end_date: 1 });

rentalSchema.plugin(softDeletePlugin);

export const Rental = mongoose.model('Rental', rentalSchema);
