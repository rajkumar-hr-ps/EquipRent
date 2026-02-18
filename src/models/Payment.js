import mongoose from 'mongoose';
import { softDeletePlugin } from '../utils/softDelete.plugin.js';

export const PAYMENT_TYPE = {
  DEPOSIT: 'deposit',
  FINAL: 'final',
  REFUND: 'refund',
  LATE_FEE: 'late_fee',
};
export const PAYMENT_TYPES = Object.values(PAYMENT_TYPE);

export const PAYMENT_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
};
export const PAYMENT_STATUSES = Object.values(PAYMENT_STATUS);

export const PAYMENT_METHOD = {
  CREDIT_CARD: 'credit_card',
  BANK_TRANSFER: 'bank_transfer',
  CASH: 'cash',
};
export const PAYMENT_METHODS = Object.values(PAYMENT_METHOD);

const paymentSchema = new mongoose.Schema(
  {
    rental_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rental',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    type: {
      type: String,
      required: true,
      enum: PAYMENT_TYPES,
    },
    status: {
      type: String,
      required: true,
      enum: PAYMENT_STATUSES,
      default: PAYMENT_STATUS.PENDING,
    },
    payment_method: {
      type: String,
      enum: PAYMENT_METHODS,
    },
    idempotency_key: {
      type: String,
      required: true,
      unique: true,
    },
    processed_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

paymentSchema.index({ rental_id: 1, status: 1 });

paymentSchema.plugin(softDeletePlugin);

export const Payment = mongoose.model('Payment', paymentSchema);
