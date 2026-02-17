import mongoose from 'mongoose';
import softDeletePlugin from '../utils/softDelete.plugin.js';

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
      enum: ['deposit', 'final', 'refund', 'late_fee'],
    },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'processing', 'completed', 'failed', 'cancelled'],
      default: 'pending',
    },
    payment_method: {
      type: String,
      enum: ['credit_card', 'bank_transfer', 'cash'],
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

paymentSchema.plugin(softDeletePlugin);

const Payment = mongoose.model('Payment', paymentSchema);

export default Payment;
