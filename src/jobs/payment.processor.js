import Payment from '../models/Payment.js';
import Rental from '../models/Rental.js';

// Simulate external payment processing
async function processExternalPayment(payment) {
  return { success: true };
}

// Bug 9 SOLUTION: Idempotent payment processing with deterministic keys + atomic upsert
async function processPayment(job) {
  const { rentalId, amount, type } = job.data;
  const idempotencyKey = `${rentalId}_${type}`;

  // Check for existing completed payment (idempotency guard)
  const existing = await Payment.findOne({ idempotency_key: idempotencyKey });
  if (existing && existing.status === 'completed') {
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
        status: 'processing',
        idempotency_key: idempotencyKey,
      },
    },
    { upsert: true, new: true }
  );

  // If another worker already completed this, return early
  if (payment.status === 'completed') {
    return payment;
  }

  // Reset failed status for retry
  if (payment.status === 'failed') {
    payment.status = 'processing';
    await payment.save();
  }

  try {
    await processExternalPayment(payment);
    payment.status = 'completed';
    payment.processed_at = new Date();
    await payment.save();

    await Rental.findByIdAndUpdate(rentalId, {
      $set: { payment_status: 'paid' },
    });
  } catch (err) {
    payment.status = 'failed';
    await payment.save();
    throw err;
  }

  return payment;
}

export { processPayment, processExternalPayment };
