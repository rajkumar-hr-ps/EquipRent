import * as rentalService from '../services/rental.service.js';

export const createRental = async (req, res) => {
  const rental = await rentalService.createRental(req.user.id, req.body);
  res.status(201).json(rental);
};

export const getUserRentals = async (req, res) => {
  const rentals = await rentalService.getUserRentals(req.user.id);
  res.status(200).json(rentals);
};

export const getRentalById = async (req, res) => {
  res.status(200).json(req.rental);
};

export const returnRental = async (req, res) => {
  const rental = await rentalService.returnRental(req.rental._id, req.body);
  res.status(200).json(rental);
};

export const cancelRental = async (req, res) => {
  const rental = await rentalService.cancelRental(req.rental._id);
  res.status(200).json(rental);
};
