import Rental from '../models/Rental.js';

// Bug 7 SOLUTION: Ownership verification middleware for rental endpoints
async function requireRentalOwnership(req, res, next) {
  try {
    const rental = await Rental.findOneActive({ _id: req.params.id });
    if (!rental) {
      return res.status(404).json({ error: 'Rental not found' });
    }
    // Return 404 (not 403) to prevent rental ID enumeration
    if (rental.user_id.toString() !== req.user.id.toString()) {
      return res.status(404).json({ error: 'Rental not found' });
    }
    req.rental = rental;
    next();
  } catch (err) {
    next(err);
  }
}

export default requireRentalOwnership;
