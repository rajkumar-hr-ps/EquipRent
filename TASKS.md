# EquipRent - Task Tracker

## Branch Strategy
- **solution** branch: Fully working, bug-free codebase (current)
- **question** branch: Buggy codebase for HackerRank challenges (to be created later)

## Phase 1: Solution Branch Base Setup

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Install all dependencies | Done | express, mongoose, ioredis, bull, bullmq, dotenv, cors, helmet, morgan, http-status-codes, bcryptjs, jsonwebtoken, swagger-jsdoc, swagger-ui-express, nodemon |
| 2 | Project structure alignment to spec | Done | middleware/, services/, jobs/, features/ |
| 3 | Utility files (softDelete.plugin.js, AppError.js, helpers.js) | Done | |
| 4 | Mongoose Models (7 models) | Done | User, Category, Equipment, Rental, MaintenanceRecord, Coupon, Payment |
| 5 | Config files (env.js, db.js, redis.js, swagger.js) | Done | JWT + Swagger config added |
| 6 | Middleware (auth.js, errorHandler.js, sanitize.js, ownership.js) | Done | All correct/solution versions |
| 7 | Services (8 service files) | Done | All correct/solution versions |
| 8 | Controllers (7 controllers) | Done | |
| 9 | Routes (8 route files + index aggregator) | Done | All spec endpoints wired |
| 10 | Jobs (BullMQ queue + payment processor) | Done | Idempotent processor |
| 11 | Swagger API documentation | Done | swagger-ui at /api-docs |
| 12 | Wire up app.js and server.js | Done | Verified module loads OK |

## Phase 2: Bug Tasks (Not Finalized - To Be Assigned Later)

These will be introduced on the **question** branch by reverting solution code to buggy versions.

| # | Bug | Difficulty | Area | Key File(s) |
|---|-----|-----------|------|-------------|
| 1 | Rental cost flat daily rate (no tiered pricing) | Easy | Pricing | rental.service.js |
| 2 | Equipment availability returns raw total | Easy | Query | availability.service.js |
| 3 | Input sanitization only top-level | Easy | Security | middleware/sanitize.js |
| 4 | Coupon validation no business rules | Medium | Validation | coupon.service.js |
| 5 | Equipment cache static key, no TTL | Medium | Caching | cache.service.js, equipment.controller.js |
| 6 | Maintenance no validation | Medium | Business Logic | maintenance.service.js |
| 7 | Rental endpoints no ownership check (IDOR) | Medium | Authorization | middleware/ownership.js, rental.routes.js, rental.controller.js |
| 8 | Concurrent booking race condition (TOCTOU) | Hard | Concurrency | rental.service.js |
| 9 | Payment job not idempotent | Hard | Distributed | jobs/payment.processor.js |
| 10 | Rental cancellation no rollback | Hard | State Mgmt | rental.service.js |

## Phase 3: Feature Tasks (Not Finalized - To Be Assigned Later)

Stub endpoints to be implemented by candidates on the **question** branch.

| # | Feature | Difficulty | Endpoint | Dir |
|---|---------|-----------|----------|-----|
| 1 | Equipment search by keyword | Easy | GET /equipment/search?q= | features/equipment_search/ |
| 2 | Category equipment summary | Easy | GET /categories/:id/summary | features/category_summary/ |
| 3 | Rental cost estimator | Medium | GET /equipment/:id/estimate | features/rental_cost_estimator/ |
| 4 | Rental extension with repricing | Medium | PATCH /rentals/:id/extend | features/rental_extension/ |
| 5 | Equipment utilization report | Hard | GET /equipment/:id/utilization | features/utilization_report/ |
| 6 | Revenue analytics with grouping | Hard | GET /analytics/revenue | features/revenue_analytics/ |
