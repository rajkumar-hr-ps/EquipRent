import rentalService from '../services/rental.service.js';

async function createRental(req, res, next) {
  try {
    const rental = await rentalService.createRental(req.user.id, req.body);
    res.status(201).json(rental);
  } catch (err) {
    next(err);
  }
}

async function getUserRentals(req, res, next) {
  try {
    const rentals = await rentalService.getUserRentals(req.user.id);
    res.status(200).json(rentals);
  } catch (err) {
    next(err);
  }
}

// Bug 7 SOLUTION: Uses pre-verified rental from ownership middleware
async function getRentalById(req, res, next) {
  try {
    res.status(200).json(req.rental);
  } catch (err) {
    next(err);
  }
}

async function returnRental(req, res, next) {
  try {
    const rental = await rentalService.returnRental(req.rental._id, req.body);
    res.status(200).json(rental);
  } catch (err) {
    next(err);
  }
}

async function cancelRental(req, res, next) {
  try {
    const rental = await rentalService.cancelRental(req.rental._id);
    res.status(200).json(rental);
  } catch (err) {
    next(err);
  }
}

export default { createRental, getUserRentals, getRentalById, returnRental, cancelRental };
