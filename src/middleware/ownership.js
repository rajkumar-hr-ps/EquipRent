import { Rental } from '../models/Rental.js';
import { NotFoundError } from '../utils/AppError.js';

export async function requireRentalOwnership(req, res, next) {
  const rental = await Rental.findOneActive({ _id: req.params.id });
  if (!rental) {
    throw new NotFoundError('Rental not found');
  }
  // Return 404 (not 403) to prevent rental ID enumeration
  if (rental.user_id.toString() !== req.user.id.toString()) {
    throw new NotFoundError('Rental not found');
  }
  req.rental = rental;
  next();
}

