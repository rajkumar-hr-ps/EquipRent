import paymentService from '../services/payment.service.js';

async function getPaymentsForRental(req, res, next) {
  try {
    const payments = await paymentService.getPaymentsForRental(req.params.id);
    res.status(200).json(payments);
  } catch (err) {
    next(err);
  }
}

export default { getPaymentsForRental };
