import swaggerJsdoc from 'swagger-jsdoc';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'EquipRent API',
      version: '1.0.0',
      description:
        'REST API for a heavy equipment rental platform — manages equipment inventory, customer rentals, maintenance scheduling, payments, and pricing.',
    },
    servers: [
      {
        url: '/api/v1',
        description: 'API v1',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            name: { type: 'string' },
            email: { type: 'string', format: 'email' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        Category: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        Equipment: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            name: { type: 'string' },
            category_id: { type: 'string' },
            daily_rate: { type: 'number' },
            weekly_rate: { type: 'number' },
            total_quantity: { type: 'integer' },
            condition: { type: 'string', enum: ['new', 'good', 'fair'] },
            year: { type: 'integer' },
            manufacturer: { type: 'string' },
            model_number: { type: 'string' },
            location: { type: 'string' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        Rental: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            user_id: { type: 'string' },
            equipment_id: { type: 'string' },
            start_date: { type: 'string', format: 'date-time' },
            delivery_date: { type: 'string', format: 'date-time' },
            end_date: { type: 'string', format: 'date-time' },
            actual_return_date: { type: 'string', format: 'date-time', nullable: true },
            status: { type: 'string', enum: ['pending', 'active', 'completed', 'overdue', 'cancelled'] },
            daily_rate: { type: 'number' },
            weekly_rate: { type: 'number' },
            total_cost: { type: 'number' },
            late_fee: { type: 'number' },
            deposit_amount: { type: 'number' },
            coupon_id: { type: 'string', nullable: true },
            discount_amount: { type: 'number' },
            notes: { type: 'string' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        MaintenanceRecord: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            equipment_id: { type: 'string' },
            start_date: { type: 'string', format: 'date-time' },
            end_date: { type: 'string', format: 'date-time' },
            reason: { type: 'string' },
            status: { type: 'string', enum: ['scheduled', 'in_progress', 'completed'] },
            units_affected: { type: 'integer' },
            technician: { type: 'string' },
            notes: { type: 'string' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        Coupon: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            code: { type: 'string' },
            discount_type: { type: 'string', enum: ['percentage', 'fixed'] },
            discount_value: { type: 'number' },
            max_uses: { type: 'integer' },
            current_uses: { type: 'integer' },
            valid_from: { type: 'string', format: 'date-time' },
            valid_to: { type: 'string', format: 'date-time' },
            min_rental_days: { type: 'integer' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        Payment: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            rental_id: { type: 'string' },
            amount: { type: 'number' },
            type: { type: 'string', enum: ['deposit', 'final', 'refund', 'late_fee'] },
            status: { type: 'string', enum: ['pending', 'processing', 'completed', 'failed', 'cancelled'] },
            payment_method: { type: 'string', enum: ['credit_card', 'bank_transfer', 'cash'] },
            idempotency_key: { type: 'string' },
            processed_at: { type: 'string', format: 'date-time', nullable: true },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        Error: {
          type: 'object',
          properties: {
            error: { type: 'string' },
          },
        },
      },
    },
    tags: [
      { name: 'Auth', description: 'Authentication & user management' },
      { name: 'Categories', description: 'Equipment category management' },
      { name: 'Equipment', description: 'Equipment inventory management' },
      { name: 'Rentals', description: 'Rental booking lifecycle' },
      { name: 'Maintenance', description: 'Equipment maintenance scheduling' },
      { name: 'Coupons', description: 'Discount coupon management' },
      { name: 'Payments', description: 'Payment tracking' },
      { name: 'Health', description: 'Server health check' },
    ],
  },
  apis: ['./src/routes/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
