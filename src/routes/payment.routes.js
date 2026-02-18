import { Router } from 'express';
import { getPaymentsForRental } from '../controllers/payment.controller.js';
import { auth } from '../middleware/auth.js';

export const router = Router();

// Mounted under /api/v1/rentals/:id/payments in the main router
router.get('/', auth, getPaymentsForRental);

