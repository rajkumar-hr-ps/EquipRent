import { Payment, PAYMENT_STATUS } from '../models/Payment.js';
import { Rental } from '../models/Rental.js';

// Simulate external payment processing
export async function processExternalPayment(payment) {
  return { success: true };
}

// Bug 9 SOLUTION: Idempotent payment processing with deterministic keys + atomic upsert
export async function processPayment(job) {
  const { rentalId, amount, type } = job.data;
  const idempotencyKey = `${rentalId}_${type}`;

  // Check for existing completed payment (idempotency guard)
  const existing = await Payment.findOne({ idempotency_key: idempotencyKey });
  if (existing && existing.status === PAYMENT_STATUS.COMPLETED) {
    return existing;
  }

  // Atomic upsert: only one processor can create the record
  const payment = await Payment.findOneAndUpdate(
    { idempotency_key: idempotencyKey },
    {
      $setOnInsert: {
        rental_id: rentalId,
        amount: amount,
        type: type,
        status: PAYMENT_STATUS.PROCESSING,
        idempotency_key: idempotencyKey,
      },
    },
    { upsert: true, new: true }
  );

  // If another worker already completed this, return early
  if (payment.status === PAYMENT_STATUS.COMPLETED) {
    return payment;
  }

  // Reset failed status for retry
  if (payment.status === PAYMENT_STATUS.FAILED) {
    payment.status = PAYMENT_STATUS.PROCESSING;
    await payment.save();
  }

  try {
    await processExternalPayment(payment);
    payment.status = PAYMENT_STATUS.COMPLETED;
    payment.processed_at = new Date();
    await payment.save();

    await Rental.findByIdAndUpdate(rentalId, {
      $set: { payment_status: 'paid' },
    });
  } catch (err) {
    payment.status = PAYMENT_STATUS.FAILED;
    await payment.save();
    throw err;
  }

  return payment;
}
