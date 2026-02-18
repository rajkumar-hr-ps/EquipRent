import * as maintenanceService from '../services/maintenance.service.js';

export const scheduleMaintenance = async (req, res) => {
  const record = await maintenanceService.scheduleMaintenance(req.params.id, req.body);
  res.status(201).json(record);
};

export const getMaintenanceRecords = async (req, res) => {
  const records = await maintenanceService.getMaintenanceRecords(req.params.id);
  res.status(200).json(records);
};

export const completeMaintenance = async (req, res) => {
  const record = await maintenanceService.completeMaintenance(req.params.id);
  res.status(200).json(record);
};
