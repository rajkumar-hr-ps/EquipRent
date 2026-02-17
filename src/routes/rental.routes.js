import { Router } from 'express';
import rentalController from '../controllers/rental.controller.js';
import auth from '../middleware/auth.js';
import requireRentalOwnership from '../middleware/ownership.js';

const router = Router();

/**
 * @swagger
 * /rentals:
 *   post:
 *     tags: [Rentals]
 *     summary: Create a new rental booking
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [equipment_id, start_date, delivery_date, end_date]
 *             properties:
 *               equipment_id:
 *                 type: string
 *               start_date:
 *                 type: string
 *                 format: date-time
 *               delivery_date:
 *                 type: string
 *                 format: date-time
 *               end_date:
 *                 type: string
 *                 format: date-time
 *               coupon_code:
 *                 type: string
 *                 description: Optional coupon code for discount
 *               notes:
 *                 type: string
 *     responses:
 *       201:
 *         description: Rental created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Rental'
 *       400:
 *         description: Validation error
 *       404:
 *         description: Equipment not found
 *       409:
 *         description: Equipment not available or booking conflict
 */
router.post('/', auth, rentalController.createRental);

/**
 * @swagger
 * /rentals:
 *   get:
 *     tags: [Rentals]
 *     summary: List current user's rentals
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of user's rentals
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Rental'
 */
router.get('/', auth, rentalController.getUserRentals);

/**
 * @swagger
 * /rentals/{id}:
 *   get:
 *     tags: [Rentals]
 *     summary: Get rental details (owner only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Rental details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Rental'
 *       404:
 *         description: Rental not found or not owned by user
 */
router.get('/:id', auth, requireRentalOwnership, rentalController.getRentalById);

/**
 * @swagger
 * /rentals/{id}/return:
 *   patch:
 *     tags: [Rentals]
 *     summary: Return rented equipment (owner only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [actual_return_date]
 *             properties:
 *               actual_return_date:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       200:
 *         description: Equipment returned, cost calculated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Rental'
 *       400:
 *         description: Rental not in returnable status
 *       404:
 *         description: Rental not found or not owned by user
 */
router.patch('/:id/return', auth, requireRentalOwnership, rentalController.returnRental);

/**
 * @swagger
 * /rentals/{id}/cancel:
 *   patch:
 *     tags: [Rentals]
 *     summary: Cancel a pending rental (owner only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Rental cancelled with side-effect rollback
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Rental'
 *       400:
 *         description: Only pending rentals can be cancelled
 *       404:
 *         description: Rental not found or not owned by user
 */
router.patch('/:id/cancel', auth, requireRentalOwnership, rentalController.cancelRental);

export default router;
