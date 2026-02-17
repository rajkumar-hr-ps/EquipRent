import equipmentService from '../services/equipment.service.js';
import cacheService from '../services/cache.service.js';
import Equipment from '../models/Equipment.js';

// Bug 5 SOLUTION: Parameterized cache keys per filter/pagination
async function listEquipment(req, res, next) {
  try {
    const { category_id, status, page, limit } = req.query;
    const cacheParams = { category_id, status, page, limit };

    const cached = await cacheService.getCachedEquipment(cacheParams);
    if (cached) return res.json(cached);

    const filter = {};
    if (category_id) filter.category_id = category_id;
    if (status) filter.status = status;

    const equipment = await Equipment.findActive(filter);
    const result = { results: equipment, total: equipment.length };

    await cacheService.cacheEquipment(cacheParams, result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function createEquipment(req, res, next) {
  try {
    const equipment = await equipmentService.createEquipment(req.body);
    // Invalidate cache on mutation
    await cacheService.invalidateEquipmentCache();
    res.status(201).json(equipment);
  } catch (err) {
    next(err);
  }
}

async function getEquipmentById(req, res, next) {
  try {
    const equipment = await equipmentService.getEquipmentById(req.params.id);
    res.status(200).json(equipment);
  } catch (err) {
    next(err);
  }
}

async function checkAvailability(req, res, next) {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'start_date and end_date are required' });
    }

    const result = await equipmentService.checkAvailability(
      req.params.id, start_date, end_date
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export default { listEquipment, createEquipment, getEquipmentById, checkAvailability };
