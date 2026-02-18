import { Router } from 'express';
import { router as authRoutes } from './auth.routes.js';
import { router as userRoutes } from './user.routes.js';
import { router as categoryRoutes } from './category.routes.js';
import { router as equipmentRoutes } from './equipment.routes.js';
import { router as rentalRoutes } from './rental.routes.js';
import { router as maintenanceRoutes } from './maintenance.routes.js';
import { router as couponRoutes } from './coupon.routes.js';
import { getPaymentsForRental } from '../controllers/payment.controller.js';
import { auth } from '../middleware/auth.js';

export const router = Router();

/**
 * @swagger
 * /health:
 *   get:
 *     tags: [Health]
 *     summary: Server health check
 *     responses:
 *       200:
 *         description: Server is running
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
  });
});

// API v1 routes
router.use('/v1/auth', authRoutes);
router.use('/v1/users', userRoutes);
router.use('/v1/categories', categoryRoutes);
router.use('/v1/equipment', equipmentRoutes);
router.use('/v1/rentals', rentalRoutes);
router.use('/v1/maintenance', maintenanceRoutes);
router.use('/v1/coupons', couponRoutes);

/**
 * @swagger
 * /rentals/{id}/payments:
 *   get:
 *     tags: [Payments]
 *     summary: List payments for a rental
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Rental ID
 *     responses:
 *       200:
 *         description: List of payments
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Payment'
 */
router.get('/v1/rentals/:id/payments', auth, getPaymentsForRental);
