import { Router } from 'express';
import authController from '../controllers/auth.controller.js';
import auth from '../middleware/auth.js';

const router = Router();

/**
 * @swagger
 * /users/me:
 *   get:
 *     tags: [Auth]
 *     summary: Get current user profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User profile
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       401:
 *         description: Not authenticated
 */
router.get('/me', auth, authController.getProfile);

export default router;
