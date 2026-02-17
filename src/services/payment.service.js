import Payment from '../models/Payment.js';
import AppError from '../utils/AppError.js';

async function getPaymentsForRental(rentalId) {
  const payments = await Payment.findActive({ rental_id: rentalId });
  return payments;
}

async function createPayment(data) {
  const payment = await Payment.create(data);
  return payment;
}

export default { getPaymentsForRental, createPayment };
