import { Router } from 'express';
import couponController from '../controllers/coupon.controller.js';
import auth from '../middleware/auth.js';

const router = Router();

/**
 * @swagger
 * /coupons:
 *   post:
 *     tags: [Coupons]
 *     summary: Create a new coupon
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code, discount_type, discount_value, max_uses, valid_from, valid_to]
 *             properties:
 *               code:
 *                 type: string
 *                 example: SUMMER20
 *               discount_type:
 *                 type: string
 *                 enum: [percentage, fixed]
 *               discount_value:
 *                 type: number
 *                 example: 20
 *               max_uses:
 *                 type: integer
 *                 example: 100
 *               valid_from:
 *                 type: string
 *                 format: date-time
 *               valid_to:
 *                 type: string
 *                 format: date-time
 *               min_rental_days:
 *                 type: integer
 *                 example: 0
 *     responses:
 *       201:
 *         description: Coupon created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Coupon'
 *       400:
 *         description: Coupon code already exists
 */
router.post('/', auth, couponController.createCoupon);

/**
 * @swagger
 * /coupons/{code}/validate:
 *   get:
 *     tags: [Coupons]
 *     summary: Validate a coupon code
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Coupon code (e.g. SUMMER20)
 *     responses:
 *       200:
 *         description: Coupon validation result
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 valid:
 *                   type: boolean
 *                 coupon:
 *                   $ref: '#/components/schemas/Coupon'
 *       400:
 *         description: Invalid coupon code
 */
router.get('/:code/validate', auth, couponController.validateCoupon);

export default router;
