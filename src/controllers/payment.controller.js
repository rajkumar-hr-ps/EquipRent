import * as paymentService from '../services/payment.service.js';

export const getPaymentsForRental = async (req, res) => {
  const payments = await paymentService.getPaymentsForRental(req.params.id);
  res.status(200).json(payments);
};
