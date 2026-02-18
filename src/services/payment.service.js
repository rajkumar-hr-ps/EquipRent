import { Payment } from '../models/Payment.js';
import { BadRequestError } from '../utils/AppError.js';

export async function getPaymentsForRental(rentalId) {
  const payments = await Payment.findActive({ rental_id: rentalId });
  return payments;
}

export async function createPayment(data) {
  const payment = await Payment.create(data);
  return payment;
}

