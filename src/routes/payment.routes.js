import { Router } from 'express';
import paymentController from '../controllers/payment.controller.js';
import auth from '../middleware/auth.js';

const router = Router();

// Mounted under /api/v1/rentals/:id/payments in the main router
router.get('/', auth, paymentController.getPaymentsForRental);

export default router;
