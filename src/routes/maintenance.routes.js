import { Router } from 'express';
import maintenanceController from '../controllers/maintenance.controller.js';
import auth from '../middleware/auth.js';

const router = Router();

/**
 * @swagger
 * /maintenance/{id}/complete:
 *   patch:
 *     tags: [Maintenance]
 *     summary: Mark maintenance as complete
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Maintenance record ID
 *     responses:
 *       200:
 *         description: Maintenance completed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MaintenanceRecord'
 *       400:
 *         description: Already completed
 *       404:
 *         description: Maintenance record not found
 */
router.patch('/:id/complete', auth, maintenanceController.completeMaintenance);

export default router;
