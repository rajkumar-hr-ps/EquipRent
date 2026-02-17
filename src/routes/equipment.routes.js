import { Router } from 'express';
import equipmentController from '../controllers/equipment.controller.js';
import maintenanceController from '../controllers/maintenance.controller.js';
import auth from '../middleware/auth.js';

const router = Router();

/**
 * @swagger
 * /equipment:
 *   get:
 *     tags: [Equipment]
 *     summary: List equipment (public, cached)
 *     parameters:
 *       - in: query
 *         name: category_id
 *         schema:
 *           type: string
 *         description: Filter by category ID
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *         description: Filter by status
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Items per page
 *     responses:
 *       200:
 *         description: Equipment list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 results:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Equipment'
 *                 total:
 *                   type: integer
 */
router.get('/', equipmentController.listEquipment);

/**
 * @swagger
 * /equipment:
 *   post:
 *     tags: [Equipment]
 *     summary: Add new equipment
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, category_id, daily_rate, weekly_rate, total_quantity, condition, year, manufacturer, model_number, location]
 *             properties:
 *               name:
 *                 type: string
 *                 example: CAT 320 Excavator
 *               category_id:
 *                 type: string
 *               daily_rate:
 *                 type: number
 *                 example: 450
 *               weekly_rate:
 *                 type: number
 *                 example: 2500
 *               total_quantity:
 *                 type: integer
 *                 example: 3
 *               condition:
 *                 type: string
 *                 enum: [new, good, fair]
 *               year:
 *                 type: integer
 *                 example: 2023
 *               manufacturer:
 *                 type: string
 *                 example: Caterpillar
 *               model_number:
 *                 type: string
 *                 example: 320GC
 *               location:
 *                 type: string
 *                 example: Warehouse A
 *     responses:
 *       201:
 *         description: Equipment created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Equipment'
 *       404:
 *         description: Category not found
 */
router.post('/', auth, equipmentController.createEquipment);

/**
 * @swagger
 * /equipment/{id}:
 *   get:
 *     tags: [Equipment]
 *     summary: Get equipment details (public)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Equipment details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Equipment'
 *       404:
 *         description: Equipment not found
 */
router.get('/:id', equipmentController.getEquipmentById);

/**
 * @swagger
 * /equipment/{id}/availability:
 *   get:
 *     tags: [Equipment]
 *     summary: Check equipment availability for a date range
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: start_date
 *         required: true
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: end_date
 *         required: true
 *         schema:
 *           type: string
 *           format: date-time
 *     responses:
 *       200:
 *         description: Availability info
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 equipment_id:
 *                   type: string
 *                 total_quantity:
 *                   type: integer
 *                 available_quantity:
 *                   type: integer
 *                 start_date:
 *                   type: string
 *                 end_date:
 *                   type: string
 *       400:
 *         description: Missing date parameters
 *       404:
 *         description: Equipment not found
 */
router.get('/:id/availability', auth, equipmentController.checkAvailability);

/**
 * @swagger
 * /equipment/{id}/maintenance:
 *   post:
 *     tags: [Maintenance]
 *     summary: Schedule maintenance for equipment
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Equipment ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [start_date, end_date, reason, units_affected]
 *             properties:
 *               start_date:
 *                 type: string
 *                 format: date-time
 *               end_date:
 *                 type: string
 *                 format: date-time
 *               reason:
 *                 type: string
 *                 example: Scheduled service
 *               units_affected:
 *                 type: integer
 *                 example: 1
 *               technician:
 *                 type: string
 *               notes:
 *                 type: string
 *     responses:
 *       201:
 *         description: Maintenance scheduled
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MaintenanceRecord'
 *       400:
 *         description: Validation error or capacity exceeded
 *       404:
 *         description: Equipment not found
 */
router.post('/:id/maintenance', auth, maintenanceController.scheduleMaintenance);

/**
 * @swagger
 * /equipment/{id}/maintenance:
 *   get:
 *     tags: [Maintenance]
 *     summary: List maintenance records for equipment
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Equipment ID
 *     responses:
 *       200:
 *         description: Maintenance records
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/MaintenanceRecord'
 *       404:
 *         description: Equipment not found
 */
router.get('/:id/maintenance', auth, maintenanceController.getMaintenanceRecords);

export default router;
