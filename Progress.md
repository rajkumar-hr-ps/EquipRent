# EquipRent - Progress Log

## Branch Strategy
- **solution**: Fully working, correct codebase (current branch)
- **question**: Will contain buggy code for HackerRank challenges (created later)

---

## Session 1: Base Setup (2026-02-17)

### Completed
- [x] Initialized Git repository
- [x] Initialized npm project with `"type": "module"`
- [x] Installed base dependencies
- [x] Created initial project structure
- [x] Implemented config files (env.js, db.js, redis.js)
- [x] Created .env, .env.example, .gitignore

---

## Session 2: Solution Branch - Full Common Codebase (2026-02-17)

### Approach Correction
Initially implemented buggy baselines; corrected to implement **fully working solution code** since this is the solution branch.

### Dependencies Added
- bcryptjs, jsonwebtoken, bullmq (auth + jobs)
- swagger-jsdoc, swagger-ui-express (API docs)

### Completed - Infrastructure
- [x] Project restructure to match spec (middleware/, services/, jobs/, features/)
- [x] Soft delete plugin (`src/utils/softDelete.plugin.js`)
- [x] AppError class (`src/utils/AppError.js`)
- [x] Helpers (`src/utils/helpers.js`)
- [x] Config updated with JWT_SECRET, JWT_EXPIRES_IN
- [x] Swagger config (`src/config/swagger.js`)

### Completed - Models (7)
- [x] User (bcrypt password hashing, comparePassword, toJSON strips password)
- [x] Category
- [x] Equipment
- [x] Rental (full status lifecycle)
- [x] MaintenanceRecord
- [x] Coupon
- [x] Payment (with idempotency_key unique index)

### Completed - Middleware (4)
- [x] auth.js - JWT verification
- [x] errorHandler.js - Global error handler
- [x] sanitize.js - Recursive NoSQL injection prevention (body + query + params)
- [x] ownership.js - Rental ownership verification (prevents IDOR)

### Completed - Services (8) - All Correct Solution Code
- [x] auth.service.js - Register, login, profile
- [x] equipment.service.js - CRUD + availability with date-range query
- [x] availability.service.js - Properly subtracts rentals + maintenance from total
- [x] rental.service.js - Tiered pricing, MongoDB transactions, full cancel rollback
- [x] maintenance.service.js - Overlap/capacity validation
- [x] coupon.service.js - Full business rules + atomic usage tracking
- [x] payment.service.js - Payment listing
- [x] cache.service.js - Parameterized keys, TTL, invalidation

### Completed - Controllers (7)
- [x] auth, category, equipment, rental, maintenance, coupon, payment

### Completed - Routes with Swagger Docs
- [x] POST /api/v1/auth/register, POST /api/v1/auth/login
- [x] GET /api/v1/users/me
- [x] GET/POST /api/v1/categories, GET /:id
- [x] GET/POST /api/v1/equipment, GET /:id, GET /:id/availability
- [x] POST/GET /api/v1/equipment/:id/maintenance
- [x] PATCH /api/v1/maintenance/:id/complete
- [x] POST/GET /api/v1/rentals, GET /:id, PATCH /:id/return, PATCH /:id/cancel
- [x] POST /api/v1/coupons, GET /:code/validate
- [x] GET /api/v1/rentals/:id/payments
- [x] GET /api/health

### Completed - Jobs
- [x] BullMQ queue setup (src/jobs/queue.js)
- [x] Idempotent payment processor (src/jobs/payment.processor.js)

### Completed - Swagger
- [x] Swagger UI at /api-docs
- [x] All endpoints documented with schemas, request/response examples
- [x] 8 tag categories: Auth, Categories, Equipment, Rentals, Maintenance, Coupons, Payments, Health

### Solution Code Summary (All 10 Bug Areas Fixed)
| Area | What's Correct |
|------|---------------|
| Pricing | Tiered: weekly_rate for full weeks + daily_rate for remaining |
| Availability | Queries Rental + MaintenanceRecord collections for date-range overlap |
| Sanitization | Recursive sanitizeValue() across body, query, params |
| Coupons | Expiry, max_uses, min_rental_days validation + atomic $inc |
| Cache | buildCacheKey() with params, 5-min TTL, invalidation on mutations |
| Maintenance | Overlap detection, capacity check against rentals + existing maintenance |
| Ownership | requireRentalOwnership middleware on detail/return/cancel routes |
| Concurrency | MongoDB transactions wrapping availability check + rental creation |
| Payments | Deterministic idempotency key + atomic upsert |
| Cancellation | Coupon rollback, payment cancellation/refund, NO deleted_at, cache invalidation |

### Pending
- [ ] Bug tasks (to be introduced on question branch)
- [ ] Feature tasks (stubs to be added when finalized)
