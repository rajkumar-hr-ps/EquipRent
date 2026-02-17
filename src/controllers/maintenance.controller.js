import maintenanceService from '../services/maintenance.service.js';

async function scheduleMaintenance(req, res, next) {
  try {
    const record = await maintenanceService.scheduleMaintenance(req.params.id, req.body);
    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
}

async function getMaintenanceRecords(req, res, next) {
  try {
    const records = await maintenanceService.getMaintenanceRecords(req.params.id);
    res.status(200).json(records);
  } catch (err) {
    next(err);
  }
}

async function completeMaintenance(req, res, next) {
  try {
    const record = await maintenanceService.completeMaintenance(req.params.id);
    res.status(200).json(record);
  } catch (err) {
    next(err);
  }
}

export default { scheduleMaintenance, getMaintenanceRecords, completeMaintenance };
