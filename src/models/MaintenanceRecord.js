import mongoose from 'mongoose';
import softDeletePlugin from '../utils/softDelete.plugin.js';

const maintenanceRecordSchema = new mongoose.Schema(
  {
    equipment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Equipment',
      required: true,
    },
    start_date: {
      type: Date,
      required: true,
    },
    end_date: {
      type: Date,
      required: true,
    },
    reason: {
      type: String,
      required: true,
      maxlength: 500,
    },
    status: {
      type: String,
      required: true,
      enum: ['scheduled', 'in_progress', 'completed'],
      default: 'scheduled',
    },
    units_affected: {
      type: Number,
      required: true,
      min: 1,
    },
    technician: {
      type: String,
    },
    notes: {
      type: String,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

maintenanceRecordSchema.plugin(softDeletePlugin);

const MaintenanceRecord = mongoose.model('MaintenanceRecord', maintenanceRecordSchema);

export default MaintenanceRecord;
