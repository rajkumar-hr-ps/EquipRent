# EquipRent
# EquipRent — Heavy Equipment Rental Platform — Application Specification

**Version:** 4.0.0
**Date:** 2026-02-17
**Runtime:** Node.js (Express + MongoDB + Mongoose + Redis + Bull)
**Challenge Mode:** Mixed (Bugs + Features — pick from candidates below)
**Rules Reference:** [TASK_CREATION_RULES.md](./TASK_CREATION_RULES.md)

---

## 1. Application Overview

### 1.1 Domain

A REST API for a heavy equipment rental company that manages construction and industrial equipment inventory, customer rentals, maintenance scheduling, payments, and pricing. Think United Rentals or Sunbelt Rentals — customers browse available equipment, create rental bookings with delivery scheduling, apply discount coupons, and return equipment with automated cost calculations including late fees.

### 1.2 Core Business Flows

**Equipment Management:**
- Catalog equipment by category (Excavators, Cranes, Generators, Compressors, etc.)
- Track equipment **quantity** — e.g., 3 JCBs, 5 generators (not individual serial-tracked units)
- Schedule maintenance periods that reduce available quantity
- Cache equipment listings in Redis for performance

**Rental Lifecycle:**
- Customer books equipment for a date range (booking creates the record)
- Equipment is **delivered** on `delivery_date` — availability is blocked from this point
- Customer uses equipment during the rental period
- Equipment is **returned** — system calculates final cost, applies coupons, processes late fees
- Payment is processed asynchronously via Bull job queue

**Key Distinction — Booking Time vs Delivery Time:**
- `created_at`: when the booking record was created
- `start_date`: the official start of the rental period (customer's perspective)
- `delivery_date`: when equipment is physically delivered (equipment becomes unavailable)
- `end_date`: expected return date
- `actual_return_date`: when equipment was actually returned

Equipment is physically **unavailable** from `delivery_date` to `actual_return_date` (or `end_date` if not yet returned). Availability checks must use these dates, not booking dates.

**Pricing Model:**
- Daily rate: per day for short rentals (< 7 days)
- Weekly rate: discounted rate for full weeks (≥ 7 days)
- Deposit: 20% of estimated rental cost
- Late fee: 150% of daily rate per overdue day (calculated from expected return based on delivery)
- Coupons: percentage or fixed-amount discounts on rental cost

**Async Processing:**
- Payment processing via Bull job queue (Redis-backed)
- Payment jobs must be idempotent (retries don't double-charge)

### 1.3 Tech Stack

| Component | Technology | Version |
|-----------|-----------|---------|
| **Runtime** | Node.js | 18.x+ |
| **Framework** | Express.js | 4.x |
| **Database** | MongoDB | 6.x+ |
| **ODM** | Mongoose | 7.x+ |
| **Cache** | Redis | 7.x+ |
| **Job Queue** | Bull | 4.x+ |
| **Authentication** | JWT (jsonwebtoken) | HS256 |
| **Password Hashing** | bcryptjs | — |
| **Testing** | Mocha + Chai + Supertest | Mocha 10.x, Chai 4.x |
| **Test Reporter** | mocha-junit-reporter | Dual output (spec + XML) |

---

## 2. Data Models (7 Entities)

### 2.1 Soft Delete Pattern (Base)

All models use a Mongoose plugin for soft deletion:

```javascript
// src/utils/softDelete.plugin.js
schema.add({ deleted_at: { type: Date, default: null } });
schema.statics.findActive = function(filter = {}) {
  return this.find({ ...filter, deleted_at: null });
};
schema.statics.findOneActive = function(filter = {}) {
  return this.findOne({ ...filter, deleted_at: null });
};
schema.statics.countActive = function(filter = {}) {
  return this.countDocuments({ ...filter, deleted_at: null });
};
```

### 2.2 User

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | Auto | — |
| `name` | String | Required, max 100, trim | Full name |
| `email` | String | Required, unique, lowercase | Login identifier |
| `password` | String | Required, min 6 | Bcrypt hashed |
| `created_at` | Date | Auto (timestamps) | — |
| `updated_at` | Date | Auto (timestamps) | — |
| `deleted_at` | Date | Default null | Soft delete |

### 2.3 Category

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | Auto | — |
| `name` | String | Required, unique, max 100 | e.g., "Excavators", "Cranes" |
| `description` | String | Optional, max 500 | Category description |
| `created_at` | Date | Auto | — |
| `updated_at` | Date | Auto | — |
| `deleted_at` | Date | Default null | Soft delete |

### 2.4 Equipment

Equipment represents a **type/model** with a quantity (e.g., "CAT 320 Excavator × 3 units"), not individual serial-tracked units.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | Auto | — |
| `name` | String | Required, max 200, trim | e.g., "CAT 320 Excavator" |
| `category_id` | ObjectId | Required, ref: Category | Category reference |
| `daily_rate` | Number | Required, > 0 | Cost per day |
| `weekly_rate` | Number | Required, > 0 | Cost per week (discounted) |
| `total_quantity` | Number | Required, ≥ 1 | Total units owned (e.g., 3) |
| `condition` | String | Required, enum | `new`, `good`, `fair` |
| `year` | Number | Required | Manufacturing year |
| `manufacturer` | String | Required, max 100 | Equipment maker |
| `model_number` | String | Required, max 50 | Model identifier |
| `location` | String | Required, max 200 | Storage location |
| `created_at` | Date | Auto | — |
| `updated_at` | Date | Auto | — |
| `deleted_at` | Date | Default null | Soft delete |

**Availability (computed, not stored):**
```
available_quantity = total_quantity
  - count(active/pending rentals overlapping the requested period by delivery_date)
  - count(active maintenance records overlapping the requested period)
```

### 2.5 Rental

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | Auto | — |
| `user_id` | ObjectId | Required, ref: User | Customer |
| `equipment_id` | ObjectId | Required, ref: Equipment | Equipment type booked |
| `start_date` | Date | Required | Official rental start (booking perspective) |
| `delivery_date` | Date | Required | Physical delivery date (**blocks availability from here**) |
| `end_date` | Date | Required | Expected return date |
| `actual_return_date` | Date | Default null | When actually returned |
| `status` | String | Required, enum | `pending`, `active`, `completed`, `overdue`, `cancelled` |
| `daily_rate` | Number | Required | Rate locked at booking time |
| `total_cost` | Number | Default 0 | Final cost (set on return) |
| `late_fee` | Number | Default 0 | Late surcharge |
| `deposit_amount` | Number | Required | 20% of estimated cost |
| `coupon_id` | ObjectId | Optional, ref: Coupon | Applied coupon |
| `discount_amount` | Number | Default 0 | Discount from coupon |
| `notes` | String | Optional, max 500 | — |
| `created_at` | Date | Auto | — |
| `updated_at` | Date | Auto | — |
| `deleted_at` | Date | Default null | Soft delete |

**Status Lifecycle:**
```
pending ──→ active       (equipment delivered)
        ──→ cancelled    (before delivery)
active  ──→ completed    (returned on time or early)
        ──→ overdue      (past end_date, not returned)
overdue ──→ completed    (returned late, with late fee)
```

### 2.6 MaintenanceRecord

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | Auto | — |
| `equipment_id` | ObjectId | Required, ref: Equipment | Equipment under maintenance |
| `start_date` | Date | Required | Maintenance start |
| `end_date` | Date | Required | Maintenance end |
| `reason` | String | Required, max 500 | Reason for maintenance |
| `status` | String | Required, enum | `scheduled`, `in_progress`, `completed` |
| `units_affected` | Number | Required, ≥ 1 | How many units are in maintenance |
| `technician` | String | Optional | Assigned technician |
| `notes` | String | Optional | — |
| `created_at` | Date | Auto | — |
| `updated_at` | Date | Auto | — |
| `deleted_at` | Date | Default null | Soft delete |

### 2.7 Coupon

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | Auto | — |
| `code` | String | Required, unique, uppercase | e.g., "SUMMER20" |
| `discount_type` | String | Required, enum | `percentage`, `fixed` |
| `discount_value` | Number | Required, > 0 | Percentage (0-100) or fixed amount |
| `max_uses` | Number | Required, ≥ 1 | Maximum total redemptions |
| `current_uses` | Number | Default 0 | Current redemption count |
| `valid_from` | Date | Required | Start of validity period |
| `valid_to` | Date | Required | End of validity period |
| `min_rental_days` | Number | Default 0 | Minimum rental duration to qualify |
| `created_at` | Date | Auto | — |
| `updated_at` | Date | Auto | — |
| `deleted_at` | Date | Default null | Soft delete |

### 2.8 Payment

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | Auto | — |
| `rental_id` | ObjectId | Required, ref: Rental | Associated rental |
| `amount` | Number | Required | Payment amount |
| `type` | String | Required, enum | `deposit`, `final`, `refund`, `late_fee` |
| `status` | String | Required, enum | `pending`, `processing`, `completed`, `failed` |
| `payment_method` | String | Optional, enum | `credit_card`, `bank_transfer`, `cash` |
| `idempotency_key` | String | Required, unique | Prevents duplicate processing |
| `processed_at` | Date | Default null | When payment was finalized |
| `created_at` | Date | Auto | — |
| `updated_at` | Date | Auto | — |
| `deleted_at` | Date | Default null | Soft delete |

---

## 3. API Endpoints

### 3.1 Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/v1/auth/register` | No | Register user |
| POST | `/api/v1/auth/login` | No | Login, get JWT |
| GET | `/api/v1/users/me` | Yes | Current user profile |

### 3.2 Categories

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/v1/categories` | No | List categories (public) |
| POST | `/api/v1/categories` | Yes | Create category |
| GET | `/api/v1/categories/:id` | No | Get category (public) |

### 3.3 Equipment

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/v1/equipment` | No | List equipment (public, cached in Redis, with filters + pagination) |
| POST | `/api/v1/equipment` | Yes | Add equipment |
| GET | `/api/v1/equipment/:id` | No | Get equipment details (public) |
| GET | `/api/v1/equipment/:id/availability?start_date=...&end_date=...` | Yes | Check availability for date range |

### 3.4 Maintenance

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/v1/equipment/:id/maintenance` | Yes | Schedule maintenance |
| GET | `/api/v1/equipment/:id/maintenance` | Yes | List maintenance records |
| PATCH | `/api/v1/maintenance/:id/complete` | Yes | Mark maintenance complete |

### 3.5 Rentals

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/v1/rentals` | Yes | Create rental (with optional coupon_code) |
| GET | `/api/v1/rentals` | Yes | List current user's rentals |
| GET | `/api/v1/rentals/:id` | Yes | Get rental details |
| PATCH | `/api/v1/rentals/:id/return` | Yes | Return equipment (triggers payment job) |
| PATCH | `/api/v1/rentals/:id/cancel` | Yes | Cancel rental (pending only) |

### 3.6 Coupons

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/v1/coupons` | Yes | Create coupon |
| GET | `/api/v1/coupons/:code/validate` | Yes | Validate coupon code |

### 3.7 Payments

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/v1/rentals/:id/payments` | Yes | List payments for a rental |

### 3.8 Feature Endpoints (stubbed for candidate)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/v1/equipment/search?q=<keyword>` | No | Search equipment (public) |
| GET | `/api/v1/categories/:id/summary` | No | Category equipment summary (public) |
| GET | `/api/v1/equipment/:id/estimate?start_date=...&end_date=...` | Yes | Cost estimator |
| PATCH | `/api/v1/rentals/:id/extend` | Yes | Rental extension with repricing |
| GET | `/api/v1/equipment/:id/utilization?start_date=...&end_date=...` | Yes | Utilization report |
| GET | `/api/v1/analytics/revenue?start_date=...&end_date=...&group_by=...` | Yes | Revenue analytics with grouping |

### 3.9 Pricing Rules

| Rule | Formula |
|------|---------|
| **Estimated cost** | Tiered: weekly_rate for full weeks + daily_rate for remaining (or daily_rate × days if < 7) |
| **Deposit** | `estimated_cost × 0.20` |
| **Coupon discount** | `percentage: cost × (value/100)` or `fixed: min(value, cost)` |
| **Late fee** | `late_days × daily_rate × 1.5` (from delivery-based expected return) |
| **Total cost** | `base_cost - discount + late_fee` |

**Late fee base date:** Expected return = `delivery_date + rental_days`. Late days counted from this point, NOT from `start_date + rental_days`.

---

## 4. Project Structure

```
src/
  app.js                              # Express app, middleware
  server.js                           # Server entry point
  config/
    db.js                             # MongoDB connection
    redis.js                          # Redis client
    env.js                            # Environment config
  middleware/
    auth.js                           # JWT authentication
    errorHandler.js                   # Centralized error handler
  models/
    User.js
    Category.js
    Equipment.js
    Rental.js
    MaintenanceRecord.js
    Coupon.js
    Payment.js
  routes/
    auth.routes.js
    category.routes.js
    equipment.routes.js
    rental.routes.js
    maintenance.routes.js
    coupon.routes.js
    payment.routes.js
  controllers/
    auth.controller.js
    category.controller.js
    equipment.controller.js
    rental.controller.js
    maintenance.controller.js
    coupon.controller.js
    payment.controller.js
  services/
    auth.service.js
    equipment.service.js
    rental.service.js
    maintenance.service.js
    coupon.service.js
    payment.service.js
    cache.service.js                  # Redis cache helper
    availability.service.js           # Equipment availability calculations
  jobs/
    payment.processor.js              # Bull job: process payments
    queue.js                          # Bull queue setup
  utils/
    softDelete.plugin.js
    AppError.js
    helpers.js
  features/
    equipment_search/
      routes.js
      controller.js                   # FEATURE stub
    category_summary/
      routes.js
      controller.js                   # FEATURE stub
    rental_cost_estimator/
      routes.js
      controller.js                   # FEATURE stub
    rental_extension/
      routes.js
      controller.js                   # FEATURE stub
    utilization_report/
      routes.js
      controller.js                   # FEATURE stub
    revenue_analytics/
      routes.js
      controller.js                   # FEATURE stub
tests/
  bug*.test.js                        # One test file per bug task
  feat*.test.js                       # One test file per feature task
  helpers/
    setup.js                          # Test DB + Redis setup/teardown
    factory.js                        # Test data factories
config.json
package.json
```

---

## 5. Bug Candidates (10)

> **Purpose:** Review all 10 candidates and select the desired number. Each is a standalone HackerRank question (codebase-style). Each fix requires writing a **substantial chunk of code** (15-50+ lines), not a one-line operator or variable change. Bugs are diverse across pricing, security, authorization, caching, validation, concurrency, distributed systems, and state management.
>
> **Research basis:** Bug designs informed by real-world equipment rental platform issues — concurrent booking failures, tiered pricing miscalculations, cache staleness, and multi-model state inconsistencies documented across StackOverflow, GitHub issues, and industry post-mortems.
>
> **Test structure:** Each question has **multiple test cases** (6-12) covering validation, core logic, edge cases, and response structure — following the same pattern as the banking app's balance_snapshot feature.

### Bug Candidate Overview

| # | Difficulty | Time | Title | Area | Fix Size | Tests |
|---|-----------|------|-------|------|----------|-------|
| 1 | Easy | ~20-30 min | Rental cost uses flat daily rate — no weekly/monthly tier pricing | Pricing / Algorithm | ~20 lines | 8 |
| 2 | Easy | ~20-30 min | Equipment availability returns raw total — ignores rentals and maintenance | Data Aggregation / Query | ~22 lines | 8 |
| 3 | Easy | ~20-30 min | Input sanitization only checks top-level — nested NoSQL operators bypass | Security / Middleware | ~20 lines | 7 |
| 4 | Medium | ~30-45 min | Coupon validation checks only existence — no business rules, non-atomic usage | Validation / Concurrency | ~35 lines | 10 |
| 5 | Medium | ~30-45 min | Equipment cache uses static key + no TTL + no invalidation on mutations | Caching / Infrastructure | ~30 lines | 8 |
| 6 | Medium | ~30-45 min | Maintenance scheduling has no validation — allows overlaps and exceeding capacity | Business Logic / Query | ~35 lines | 9 |
| 7 | Medium | ~30-45 min | Rental endpoints don't verify ownership — IDOR across detail/return/cancel | Authorization / Security | ~30 lines | 8 |
| 8 | Hard | ~45-60 min | Concurrent booking exceeds quantity — TOCTOU race condition, no atomicity | Concurrency / Transactions | ~45 lines | 10 |
| 9 | Hard | ~45-60 min | Payment job not idempotent — duplicate charges on retry, no status recovery | Distributed Systems / Async | ~45 lines | 10 |
| 10 | Hard | ~45-60 min | Rental cancellation doesn't rollback side effects — orphaned data across models | State Management / Integrity | ~45 lines | 11 |

---

### Bug 1 (Easy): Rental Cost Uses Flat Daily Rate — Ignores Weekly/Monthly Tier Pricing

**Time:** ~20-30 min | **Area:** Pricing / Algorithm | **Fix Size:** ~20 lines
**Files:** `src/services/rental.service.js`
**Validates:** Understanding of tiered pricing algorithms common in rental/SaaS businesses

#### Description

The equipment model stores `daily_rate`, `weekly_rate`, and the pricing spec defines tiered pricing: rentals ≥ 7 days should use `weekly_rate` for full weeks + `daily_rate` for remaining days. The `calculateBaseCost` function completely ignores this — it multiplies `days × daily_rate` for ALL durations. A 14-day rental at $100/day ($500/week) charges $1,400 instead of the correct $1,000.

This is a common real-world pricing bug in rental platforms where the pricing engine doesn't match the advertised rates (ref: StackOverflow "rental pricing tier calculation", multiple SaaS billing libraries).

#### Symptom

Customers on longer rentals (7+ days) are systematically overcharged. The weekly discount advertised on equipment listings is never applied to invoices. Customer complaints pile up about discrepancy between listed rates and billed amounts.

#### Buggy Code (`services/rental.service.js`)

```javascript
const DAY_MS = 1000 * 60 * 60 * 24;

function calculateBaseCost(rental) {
  const days = Math.ceil(
    (rental.end_date - rental.delivery_date) / DAY_MS
  );
  return days * rental.daily_rate;
}
```

#### Solution Code

```javascript
const DAY_MS = 1000 * 60 * 60 * 24;

function calculateBaseCost(rental) {
  const days = Math.ceil(
    (rental.end_date - rental.delivery_date) / DAY_MS
  );

  if (days < 1) return 0;

  // Tiered pricing: weekly rate for full weeks, daily rate for remaining days
  if (days >= 7) {
    const fullWeeks = Math.floor(days / 7);
    const remainingDays = days % 7;
    const weekCost = fullWeeks * rental.weekly_rate;
    const dayCost = remainingDays * rental.daily_rate;
    return weekCost + dayCost;
  }

  return days * rental.daily_rate;
}
```

#### Test Cases (8)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_rental_not_found` | Return non-existent rental | Status 404 |
| 02 | Validation | `test_validation_02_missing_return_date` | Return without `actual_return_date` | Status 400 |
| 03 | Pricing | `test_pricing_03_daily_rate_under_7_days` | 3-day rental uses daily rate only | `total_cost == 300` (3 x $100) |
| 04 | Pricing | `test_pricing_04_exact_one_week` | 7-day rental uses weekly rate | `total_cost == 500` (1 x $500) |
| 05 | Pricing | `test_pricing_05_two_full_weeks` | 14-day rental = 2 weeks | `total_cost == 1000` (2 x $500), buggy returns 1400 |
| 06 | Pricing | `test_pricing_06_weeks_plus_remaining_days` | 10-day rental = 1 week + 3 days | `total_cost == 1250` ($800 + 3 x $150) |
| 07 | Pricing | `test_pricing_07_single_day_rental` | 1-day rental | `total_cost == daily_rate` |
| 08 | Response | `test_response_08_contains_required_fields` | Return response has all fields | `total_cost`, `late_fee`, `status` present with correct types |

**Key test example (test 05 — the critical case):**

```javascript
it('test_pricing_05_two_full_weeks', async () => {
  const equip = await createEquipment({
    daily_rate: 100, weekly_rate: 500, total_quantity: 2
  });
  const rental = await createRentalDirectly({
    equipment_id: equip._id, user_id: user._id,
    delivery_date: new Date('2024-03-01T00:00:00Z'),
    end_date: new Date('2024-03-15T00:00:00Z'), // 14 days
    status: 'active', daily_rate: 100, weekly_rate: 500
  });

  const res = await request(app)
    .patch(`/api/v1/rentals/${rental._id}/return`)
    .send({ actual_return_date: '2024-03-15T00:00:00Z' })
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).to.equal(200);
  // 14 days = 2 full weeks x $500 = $1,000. Buggy code: 14 x $100 = $1,400
  expect(res.body.total_cost).to.equal(1000);
});
```

---

#### Independence

Only touches `calculateBaseCost()` in rental.service.js. Doesn't affect availability checks, auth, caching, coupon logic, payment processing, maintenance, or any feature endpoint.

---

### Bug 2 (Easy): Equipment Availability Returns Raw Total — Ignores Active Rentals and Maintenance

**Time:** ~20-30 min | **Area:** Data Aggregation / Query | **Fix Size:** ~22 lines
**Files:** `src/services/equipment.service.js`
**Validates:** Ability to write MongoDB queries and aggregation pipelines across related collections

#### Description

The `getAvailableUnits` function computes how many units of an equipment type are currently available. It returns `equipment.total_quantity` directly — a static value that never changes. It never queries the `Rental` or `MaintenanceRecord` collections to subtract units that are rented out or under maintenance. Equipment with 5 units always shows "5 available" even when all are in use.

This mirrors a common real-world issue where availability calculation is implemented as a placeholder during initial development and never replaced with the actual logic (ref: multiple equipment rental SaaS post-mortems about "phantom availability").

#### Symptom

Equipment with 3 total units shows "3 available" even when 2 are rented and 1 is in maintenance. Customers see misleading availability data and attempt bookings that fail at the creation step with a confusing "not available" error — yet the listing said it was available.

#### Buggy Code (`services/equipment.service.js`)

```javascript
async function getAvailableUnits(equipmentId) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) return 0;
  return equipment.total_quantity;
}
```

#### Solution Code

```javascript
async function getAvailableUnits(equipmentId, startDate = new Date(), endDate = null) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) return 0;

  const queryStart = new Date(startDate);
  const queryEnd = endDate
    ? new Date(endDate)
    : new Date(queryStart.getTime() + 24 * 60 * 60 * 1000);

  // Count units tied up in active/pending rentals overlapping the period
  const rentedUnits = await Rental.countActive({
    equipment_id: equipmentId,
    status: { $in: ['pending', 'active'] },
    delivery_date: { $lt: queryEnd },
    end_date: { $gt: queryStart }
  });

  // Aggregate units in maintenance overlapping the period
  const maintenanceAgg = await MaintenanceRecord.aggregate([
    {
      $match: {
        equipment_id: equipment._id,
        status: { $in: ['scheduled', 'in_progress'] },
        start_date: { $lt: queryEnd },
        end_date: { $gt: queryStart },
        deleted_at: null
      }
    },
    { $group: { _id: null, total: { $sum: '$units_affected' } } }
  ]);
  const maintenanceUnits = maintenanceAgg[0]?.total || 0;

  return Math.max(0, equipment.total_quantity - rentedUnits - maintenanceUnits);
}
```

#### Test Cases (8)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_equipment_not_found` | Get details for non-existent equipment | Status 404 |
| 02 | Validation | `test_validation_02_invalid_equipment_id` | Malformed ID in URL | Status 400 or 404 |
| 03 | Availability | `test_availability_03_no_rentals_or_maintenance` | Equipment with no active usage | `available_quantity == total_quantity` |
| 04 | Availability | `test_availability_04_subtract_active_rentals` | 5 units, 2 rented | `available_quantity == 3`, buggy returns 5 |
| 05 | Availability | `test_availability_05_subtract_maintenance_units` | 4 units, 2 in maintenance | `available_quantity == 2`, buggy returns 4 |
| 06 | Availability | `test_availability_06_combined_rentals_and_maintenance` | 5 units: 1 rented + 2 maintenance | `available_quantity == 2` |
| 07 | Edge | `test_edge_07_all_units_committed` | All units rented or in maintenance | `available_quantity == 0` |
| 08 | Edge | `test_edge_08_completed_rentals_excluded` | Completed rentals don't reduce availability | `available_quantity == total_quantity` |

**Key test example (test 04 — the critical case):**

```javascript
it('test_availability_04_subtract_active_rentals', async () => {
  const equip = await createEquipment({ total_quantity: 5 });
  await createRentalDirectly({
    equipment_id: equip._id,
    delivery_date: new Date('2024-03-01T00:00:00Z'),
    end_date: new Date('2024-03-20T00:00:00Z'),
    status: 'active'
  });
  await createRentalDirectly({
    equipment_id: equip._id,
    delivery_date: new Date('2024-03-05T00:00:00Z'),
    end_date: new Date('2024-03-15T00:00:00Z'),
    status: 'pending'
  });

  const res = await request(app)
    .get(`/api/v1/equipment/${equip._id}`)
    .query({ date: '2024-03-10T00:00:00Z' });

  // 5 total - 2 rented = 3 available (buggy returns 5)
  expect(res.body.available_quantity).to.equal(3);
});
```

---

#### Independence

Only touches `getAvailableUnits()` in equipment.service.js. This is a read-only computation for the equipment detail endpoint. Doesn't affect rental creation (which has its own availability check), auth, caching, pricing, payment, or features.

---

### Bug 3 (Easy): Input Sanitization Only Checks Top-Level Keys — Nested MongoDB Operators Bypass It

**Time:** ~20-30 min | **Area:** Security / Middleware | **Fix Size:** ~20 lines
**Files:** `src/middleware/sanitize.js`
**Validates:** Understanding of NoSQL injection vectors and recursive data sanitization

#### Description

The app has a sanitization middleware that attempts to block MongoDB operator injection. However, it only checks **top-level keys** of `req.body` for `$` prefix — it doesn't recurse into nested objects and doesn't sanitize `req.query` or `req.params`. An attacker sends `{ email: { "$gt": "" }, password: { "$gt": "" } }` to login — the `$gt` is inside a value object, not a top-level key, so it passes through. MongoDB interprets this as "find any user with a non-empty email" — bypassing authentication.

This is OWASP's NoSQL Injection vulnerability, documented extensively in CVEs for Node.js/MongoDB applications.

#### Symptom

Authentication bypass: any attacker can log in as the first user in the database without knowing credentials. Data exfiltration is possible through crafted query operators on any endpoint that queries MongoDB.

#### Buggy Code (`middleware/sanitize.js`)

```javascript
function sanitize(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    for (const key of Object.keys(req.body)) {
      if (key.startsWith('$')) {
        delete req.body[key];
      }
    }
  }
  next();
}

module.exports = sanitize;
```

#### Solution Code

```javascript
function sanitizeValue(val) {
  if (val === null || val === undefined) return val;
  if (typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sanitizeValue);

  const cleaned = {};
  for (const [key, value] of Object.entries(val)) {
    if (key.startsWith('$')) continue; // Strip MongoDB operators
    cleaned[key] = sanitizeValue(value); // Recurse into nested objects
  }
  return cleaned;
}

function sanitize(req, res, next) {
  if (req.body) req.body = sanitizeValue(req.body);
  if (req.query) req.query = sanitizeValue(req.query);
  if (req.params) req.params = sanitizeValue(req.params);
  next();
}

module.exports = sanitize;
```

#### Test Cases (7)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Injection | `test_injection_01_login_top_level_operator` | `{ email: { "$gt": "" } }` in login | Status 400/401, no token returned |
| 02 | Injection | `test_injection_02_nested_operator` | `{ email: { nested: { "$regex": ".*" } } }` | Status 400/401, no token returned |
| 03 | Injection | `test_injection_03_query_param_injection` | `?status={"$ne": null}` on equipment list | Status 200, no crash or unexpected results |
| 04 | Injection | `test_injection_04_array_with_operators` | `{ email: [{ "$gt": "" }] }` | Status 400/401 |
| 05 | Sanitization | `test_sanitization_05_valid_login_still_works` | Normal email/password strings work | Status 200, token returned |
| 06 | Sanitization | `test_sanitization_06_wrong_password_rejected` | Valid email + wrong password | Status 401 |
| 07 | Sanitization | `test_sanitization_07_params_sanitized` | Route params with `$` prefix stripped | No crash, graceful handling |

**Key test example (test 01 — the critical case):**

```javascript
it('test_injection_01_login_top_level_operator', async () => {
  await registerUser({ email: `user_${Date.now()}@test.com`, password: 'pass123' });

  const res = await request(app).post('/api/v1/auth/login').send({
    email: { "$gt": "" },
    password: { "$gt": "" }
  });

  expect(res.status).to.be.oneOf([400, 401]);
  expect(res.body).to.not.have.property('token');
});
```

---

#### Independence

Only touches `middleware/sanitize.js`. Doesn't affect pricing, availability, caching, authorization, payment, maintenance, or features.

---

### Bug 4 (Medium): Coupon Validation Only Checks Existence — No Business Rules and Non-Atomic Usage Tracking

**Time:** ~30-45 min | **Area:** Validation / Concurrency | **Fix Size:** ~35 lines
**Files:** `src/services/coupon.service.js`
**Validates:** Implementing comprehensive business validation chains and understanding atomic database operations to prevent race conditions

#### Description

The `validateAndApplyCoupon` function finds the coupon by code and immediately calculates the discount. It performs **zero business rule validation**: expired coupons work, fully-redeemed coupons still apply, and coupons with minimum rental day requirements are honored for single-day rentals. The usage counter uses a non-atomic read-modify-write (`coupon.current_uses++; await coupon.save()`), so under concurrent load the `max_uses` limit can be exceeded.

This pattern — incomplete validation + non-atomic counters — is one of the most common production bugs in promotional/coupon systems (ref: multiple e-commerce post-mortems, Shopify community issues).

#### Symptom

- Expired coupons grant discounts months after expiry
- A coupon with `max_uses: 100` gets redeemed 150+ times under load
- A "Minimum 7 days" coupon works for 1-day rentals
- Revenue leakage from phantom discounts

#### Buggy Code (`services/coupon.service.js`)

```javascript
async function validateAndApplyCoupon(code, rentalDays, estimatedCost) {
  const coupon = await Coupon.findOneActive({ code: code.toUpperCase() });
  if (!coupon) {
    throw new AppError('Invalid coupon code', 400);
  }

  let discount = 0;
  if (coupon.discount_type === 'percentage') {
    discount = estimatedCost * (coupon.discount_value / 100);
  } else {
    discount = Math.min(coupon.discount_value, estimatedCost);
  }

  coupon.current_uses += 1;
  await coupon.save();

  return { coupon, discount };
}
```

#### Solution Code

```javascript
async function validateAndApplyCoupon(code, rentalDays, estimatedCost) {
  const now = new Date();
  const normalizedCode = code.toUpperCase().trim();

  // Atomic find + increment: only succeeds if ALL conditions are met
  const coupon = await Coupon.findOneAndUpdate(
    {
      code: normalizedCode,
      deleted_at: null,
      valid_from: { $lte: now },
      valid_to: { $gte: now },
      $expr: { $lt: ['$current_uses', '$max_uses'] }
    },
    { $inc: { current_uses: 1 } },
    { new: true }
  );

  if (!coupon) {
    // Determine specific rejection reason for user feedback
    const existing = await Coupon.findOneActive({ code: normalizedCode });
    if (!existing) throw new AppError('Invalid coupon code', 400);
    if (existing.valid_from > now) throw new AppError('Coupon is not yet active', 400);
    if (existing.valid_to < now) throw new AppError('Coupon has expired', 400);
    if (existing.current_uses >= existing.max_uses) {
      throw new AppError('Coupon usage limit reached', 400);
    }
    throw new AppError('Coupon is not valid', 400);
  }

  // Check minimum rental days (rollback usage if fails)
  if (rentalDays < coupon.min_rental_days) {
    await Coupon.findByIdAndUpdate(coupon._id, { $inc: { current_uses: -1 } });
    throw new AppError(
      `Coupon requires minimum rental of ${coupon.min_rental_days} days`, 400
    );
  }

  let discount = 0;
  if (coupon.discount_type === 'percentage') {
    discount = Math.round(estimatedCost * (coupon.discount_value / 100) * 100) / 100;
  } else {
    discount = Math.min(coupon.discount_value, estimatedCost);
  }

  return { coupon, discount };
}
```

#### Test Cases (10)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_invalid_coupon_code` | Non-existent coupon code | Status 400, "Invalid coupon code" |
| 02 | Validation | `test_validation_02_expired_coupon` | Coupon with `valid_to` in the past | Status 400, error includes "expired" |
| 03 | Validation | `test_validation_03_not_yet_active_coupon` | Coupon with `valid_from` in the future | Status 400, error includes "not yet active" |
| 04 | Validation | `test_validation_04_max_uses_exceeded` | Coupon with `current_uses >= max_uses` | Status 400, error includes "usage limit" |
| 05 | Validation | `test_validation_05_min_rental_days_not_met` | 3-day rental with 7-day minimum | Status 400, error includes "minimum rental" |
| 06 | Logic | `test_logic_06_valid_percentage_coupon_applied` | Valid 20% coupon on $1000 rental | `discount_amount == 200` |
| 07 | Logic | `test_logic_07_valid_fixed_coupon_applied` | Valid $150 fixed discount | `discount_amount == 150` |
| 08 | Logic | `test_logic_08_fixed_coupon_capped_at_cost` | $500 fixed coupon on $300 rental | `discount_amount == 300` (capped) |
| 09 | Concurrency | `test_concurrency_09_max_uses_not_exceeded_under_load` | 5 concurrent requests, max_uses=1 | At most 1 gets discount |
| 10 | Logic | `test_logic_10_usage_incremented_on_success` | Apply valid coupon | `coupon.current_uses` incremented by 1 |

**Key test example (test 02 — expired coupon):**

```javascript
it('test_validation_02_expired_coupon', async () => {
  await createCoupon({
    code: 'EXPIRED20', discount_type: 'percentage', discount_value: 20,
    valid_from: new Date('2023-01-01'), valid_to: new Date('2023-12-31'),
    max_uses: 100, current_uses: 0
  });

  const res = await request(app).post('/api/v1/rentals').send({
    equipment_id: equip._id, start_date: futureDate(1),
    delivery_date: futureDate(1), end_date: futureDate(11),
    coupon_code: 'EXPIRED20'
  }).set('Authorization', `Bearer ${token}`);

  expect(res.status).to.equal(400);
  expect(res.body.error).to.include('expired');
});
```

---

#### Independence

Only touches `coupon.service.js`. Doesn't affect base cost calculation, availability, cache, auth, ownership, payment processing, or cancellation flow.

---

### Bug 5 (Medium): Equipment Cache Uses Static Key, No TTL, and No Invalidation on Mutations

**Time:** ~30-45 min | **Area:** Caching / Data Consistency | **Fix Size:** ~30 lines
**Files:** `src/services/cache.service.js` + `src/controllers/equipment.controller.js` + `src/services/rental.service.js`
**Validates:** Understanding of cache key design, TTL strategy, and cache invalidation patterns across mutation paths

#### Description

The equipment listing endpoint caches responses in Redis with a hardcoded key `"equipment:list"`. Three compounding problems: (1) All filter/pagination combinations return the same cached response — `?category_id=X` and `?status=available` hit the same key, (2) No TTL — cache lives until server restart, (3) No invalidation when availability changes (rental created, returned, maintenance scheduled). This is the classic "stale cache" problem documented extensively in cache-aside pattern literature.

#### Symptom

User A filters by "Cranes" but sees all equipment (cached from a previous unfiltered request). Equipment booked minutes ago still shows as "available." Only a server restart refreshes the listing.

#### Buggy Code

```javascript
// services/cache.service.js
const CACHE_KEY = 'equipment:list';

async function getCachedEquipment() {
  const cached = await redis.get(CACHE_KEY);
  return cached ? JSON.parse(cached) : null;
}

async function cacheEquipment(data) {
  await redis.set(CACHE_KEY, JSON.stringify(data));
}

// controllers/equipment.controller.js
async function listEquipment(req, res) {
  const cached = await cacheService.getCachedEquipment();
  if (cached) return res.json(cached);

  const { category_id, status, page, limit } = req.query;
  const filter = {};
  if (category_id) filter.category_id = category_id;
  if (status) filter.status = status;

  const equipment = await Equipment.findActive(filter);
  const result = { results: equipment, total: equipment.length };

  await cacheService.cacheEquipment(result);
  res.json(result);
}

// services/rental.service.js — no invalidation calls anywhere
```

#### Solution Code

```javascript
// services/cache.service.js
const CACHE_PREFIX = 'equipment:';
const CACHE_TTL = 300; // 5 minutes

function buildCacheKey(params = {}) {
  const parts = Object.entries(params)
    .filter(([_, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);
  return `${CACHE_PREFIX}${parts.length ? parts.join('&') : 'all'}`;
}

async function getCachedEquipment(params) {
  const key = buildCacheKey(params);
  const cached = await redis.get(key);
  return cached ? JSON.parse(cached) : null;
}

async function cacheEquipment(params, data) {
  const key = buildCacheKey(params);
  await redis.setEx(key, CACHE_TTL, JSON.stringify(data));
}

async function invalidateEquipmentCache() {
  const keys = await redis.keys(`${CACHE_PREFIX}*`);
  if (keys.length > 0) await redis.del(keys);
}

// controllers/equipment.controller.js — use params-aware cache
async function listEquipment(req, res) {
  const { category_id, status, page, limit } = req.query;
  const cacheParams = { category_id, status, page, limit };

  const cached = await cacheService.getCachedEquipment(cacheParams);
  if (cached) return res.json(cached);

  // ... query logic ...

  await cacheService.cacheEquipment(cacheParams, result);
  res.json(result);
}

// services/rental.service.js — add invalidation at mutation points
async function createRental(userId, data) {
  // ... booking logic ...
  await cacheService.invalidateEquipmentCache();
  return rental;
}

async function returnRental(rentalId, data) {
  // ... return logic ...
  await cacheService.invalidateEquipmentCache();
  return rental;
}
```

#### Test Cases (8)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Cache | `test_cache_01_different_category_filters_return_different_results` | Filter by cat A then cat B | Each returns only its category's equipment |
| 02 | Cache | `test_cache_02_different_status_filters_return_different_results` | Filter by "available" then "maintenance" | Results match each filter |
| 03 | Cache | `test_cache_03_unfiltered_returns_all` | No filters | All equipment returned |
| 04 | Invalidation | `test_invalidation_04_booking_updates_cached_availability` | Book equipment, re-fetch | `available_quantity` reflects booking |
| 05 | Invalidation | `test_invalidation_05_return_updates_cached_availability` | Return equipment, re-fetch | `available_quantity` reflects return |
| 06 | TTL | `test_ttl_06_cache_expires_after_ttl` | Wait for TTL, re-fetch | Fresh data returned (not stale) |
| 07 | Edge | `test_edge_07_pagination_params_produce_different_cache` | Page 1 vs page 2 | Different results per page |
| 08 | Edge | `test_edge_08_empty_filter_and_populated_filter_differ` | `?category_id=X` vs no filter | Not same cached result |

**Key test example (test 01 — different filters):**

```javascript
it('test_cache_01_different_category_filters', async () => {
  const cat1 = await createCategory({ name: 'Excavators' });
  const cat2 = await createCategory({ name: 'Cranes' });
  await createEquipment({ category_id: cat1._id, name: 'CAT 320' });
  await createEquipment({ category_id: cat2._id, name: 'Liebherr LTM' });

  const res1 = await request(app).get('/api/v1/equipment')
    .query({ category_id: cat1._id.toString() });
  expect(res1.body.results).to.have.lengthOf(1);
  expect(res1.body.results[0].name).to.include('CAT');

  const res2 = await request(app).get('/api/v1/equipment')
    .query({ category_id: cat2._id.toString() });
  expect(res2.body.results).to.have.lengthOf(1);
  expect(res2.body.results[0].name).to.include('Liebherr');
});
```

---

#### Independence

Only touches cache service and cache call sites. Doesn't affect pricing, coupon validation, auth, ownership, availability computation, payment, maintenance, or features.

---

### Bug 6 (Medium): Maintenance Scheduling Has No Validation — Allows Overlapping Periods and Exceeding Capacity

**Time:** ~30-45 min | **Area:** Business Logic / Validation / Query | **Fix Size:** ~35 lines
**Files:** `src/services/maintenance.service.js`
**Validates:** Writing complex validation logic with overlap detection, cross-model capacity checks, and aggregation pipelines

#### Description

The maintenance scheduling endpoint creates a `MaintenanceRecord` without any validation beyond checking equipment existence. You can schedule maintenance for 5 units when equipment only has 3, create overlapping maintenance windows that exceed capacity, and schedule maintenance during periods when units are rented out. This is a common issue in fleet management systems where maintenance scheduling is added as an afterthought without considering interactions with the booking system.

#### Symptom

- Database shows 10 units under maintenance for equipment with 3 total
- Two overlapping windows each claim 2 of 3 units — 4 committed, only 3 exist
- System schedules maintenance for a unit that's on an active rental site

#### Buggy Code (`services/maintenance.service.js`)

```javascript
async function scheduleMaintenance(equipmentId, data) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) throw new AppError('Equipment not found', 404);

  const record = await MaintenanceRecord.create({
    equipment_id: equipmentId,
    start_date: data.start_date,
    end_date: data.end_date,
    reason: data.reason,
    units_affected: data.units_affected,
    status: 'scheduled'
  });

  return record;
}
```

#### Solution Code

```javascript
async function scheduleMaintenance(equipmentId, data) {
  const equipment = await Equipment.findOneActive({ _id: equipmentId });
  if (!equipment) throw new AppError('Equipment not found', 404);

  const startDate = new Date(data.start_date);
  const endDate = new Date(data.end_date);

  if (endDate <= startDate) {
    throw new AppError('end_date must be after start_date', 400);
  }

  if (data.units_affected < 1 || data.units_affected > equipment.total_quantity) {
    throw new AppError(
      `units_affected must be between 1 and ${equipment.total_quantity}`, 400
    );
  }

  // Count units already in maintenance during this period
  const maintenanceAgg = await MaintenanceRecord.aggregate([
    {
      $match: {
        equipment_id: equipment._id,
        status: { $in: ['scheduled', 'in_progress'] },
        start_date: { $lt: endDate },
        end_date: { $gt: startDate },
        deleted_at: null
      }
    },
    { $group: { _id: null, totalUnits: { $sum: '$units_affected' } } }
  ]);
  const unitsInMaintenance = maintenanceAgg[0]?.totalUnits || 0;

  // Count units rented during this period
  const rentedUnits = await Rental.countActive({
    equipment_id: equipmentId,
    status: { $in: ['pending', 'active'] },
    delivery_date: { $lt: endDate },
    end_date: { $gt: startDate }
  });

  const totalCommitted = unitsInMaintenance + rentedUnits + data.units_affected;
  if (totalCommitted > equipment.total_quantity) {
    const available = equipment.total_quantity - unitsInMaintenance - rentedUnits;
    throw new AppError(
      `Only ${Math.max(0, available)} units available for maintenance in this period`, 400
    );
  }

  const record = await MaintenanceRecord.create({
    equipment_id: equipmentId,
    start_date: startDate,
    end_date: endDate,
    reason: data.reason,
    units_affected: data.units_affected,
    status: 'scheduled'
  });

  return record;
}
```

#### Test Cases (9)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_equipment_not_found` | Schedule maintenance for non-existent equipment | Status 404 |
| 02 | Validation | `test_validation_02_end_date_before_start` | `end_date <= start_date` | Status 400 |
| 03 | Validation | `test_validation_03_units_exceed_total_quantity` | 5 units for 3-unit equipment | Status 400, error includes "units_affected" |
| 04 | Validation | `test_validation_04_zero_units` | `units_affected: 0` | Status 400 |
| 05 | Capacity | `test_capacity_05_overlapping_maintenance_exceeds_capacity` | 2 units + 2 units overlapping for 3-unit equipment | Status 400, "available for maintenance" |
| 06 | Capacity | `test_capacity_06_active_rentals_reduce_maintenance_capacity` | 2 rented + try 2 maintenance for 3-unit equipment | Status 400 |
| 07 | Logic | `test_logic_07_non_overlapping_maintenance_allowed` | Sequential maintenance windows | Status 201 |
| 08 | Logic | `test_logic_08_within_capacity_maintenance_allowed` | 1 unit maintenance for 3-unit equipment | Status 201 |
| 09 | Response | `test_response_09_contains_required_fields` | Successful scheduling response | All required fields present |

**Key test example (test 05 — overlapping capacity):**

```javascript
it('test_capacity_05_overlapping_maintenance_exceeds_capacity', async () => {
  const equip = await createEquipment({ total_quantity: 3 });
  await request(app)
    .post(`/api/v1/equipment/${equip._id}/maintenance`)
    .send({
      start_date: futureDate(5), end_date: futureDate(20),
      reason: 'Service A', units_affected: 2
    }).set('Authorization', `Bearer ${token}`);

  const res = await request(app)
    .post(`/api/v1/equipment/${equip._id}/maintenance`)
    .send({
      start_date: futureDate(10), end_date: futureDate(15),
      reason: 'Service B', units_affected: 2
    }).set('Authorization', `Bearer ${token}`);

  expect(res.status).to.equal(400);
  expect(res.body.error).to.include('available for maintenance');
});
```

---

#### Independence

Only touches `maintenance.service.js`. Doesn't affect pricing, coupons, caching, auth, ownership, rental creation, payment, or features.

---

### Bug 7 (Medium): Rental Endpoints Don't Verify Ownership — IDOR (Insecure Direct Object Reference) Across Detail/Return/Cancel

**Time:** ~30-45 min | **Area:** Authorization / Security (IDOR/BOLA) | **Fix Size:** ~30 lines
**Files:** `src/middleware/ownership.js` (new) + `src/routes/rental.routes.js` + `src/controllers/rental.controller.js`
**Validates:** Understanding of OWASP API Security Top 10 #1 and Express middleware architecture

#### Description

The rental **list** endpoint filters by `user_id: req.user.id`. But the **detail**, **return**, and **cancel** endpoints look up rentals by ID without any ownership check. Any authenticated user who knows (or guesses) a rental ID can view details, trigger equipment returns, or cancel other users' bookings. The fix requires writing an authorization middleware and integrating it into the route chain — not just changing a query filter.

This is OWASP API Top 10 #1 — Broken Object-Level Authorization (BOLA). The most commonly reported API vulnerability.

#### Symptom

User A creates a rental. User B accesses `GET /api/v1/rentals/{A's_rental_id}` and sees full details. Worse, User B can `PATCH /rentals/{id}/cancel` and cancel User A's booking.

#### Buggy Code (`controllers/rental.controller.js`)

```javascript
async function getRentalById(req, res) {
  const rental = await Rental.findOneActive({ _id: req.params.id });
  if (!rental) return res.status(404).json({ error: 'Rental not found' });
  res.json(rental);
}

async function returnRental(req, res) {
  const rental = await Rental.findOneActive({ _id: req.params.id });
  if (!rental) return res.status(404).json({ error: 'Rental not found' });
  // ... return processing on ANY user's rental
}

async function cancelRental(req, res) {
  const rental = await Rental.findOneActive({ _id: req.params.id });
  if (!rental) return res.status(404).json({ error: 'Rental not found' });
  // ... cancel processing on ANY user's rental
}
```

#### Solution Code

```javascript
// middleware/ownership.js — NEW FILE
const Rental = require('../models/Rental');

async function requireRentalOwnership(req, res, next) {
  try {
    const rental = await Rental.findOneActive({ _id: req.params.id });
    if (!rental) {
      return res.status(404).json({ error: 'Rental not found' });
    }
    // Return 404 (not 403) to prevent ID enumeration
    if (rental.user_id.toString() !== req.user.id.toString()) {
      return res.status(404).json({ error: 'Rental not found' });
    }
    req.rental = rental; // Attach verified rental for downstream handlers
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = requireRentalOwnership;

// routes/rental.routes.js — apply to protected routes
const requireOwnership = require('../middleware/ownership');
router.get('/:id', auth, requireOwnership, controller.getRentalById);
router.patch('/:id/return', auth, requireOwnership, controller.returnRental);
router.patch('/:id/cancel', auth, requireOwnership, controller.cancelRental);

// controllers/rental.controller.js — use pre-verified rental
async function getRentalById(req, res) {
  res.json(req.rental);
}

async function returnRental(req, res) {
  const rental = req.rental; // Already verified by middleware
  // ... process return
}

async function cancelRental(req, res) {
  const rental = req.rental; // Already verified by middleware
  // ... process cancel
}
```

#### Test Cases (8)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Authorization | `test_auth_01_user_a_cannot_view_user_b_rental` | GET other user's rental | Status 404 |
| 02 | Authorization | `test_auth_02_user_a_cannot_cancel_user_b_rental` | PATCH cancel other user's rental | Status 404, rental NOT cancelled |
| 03 | Authorization | `test_auth_03_user_a_cannot_return_user_b_rental` | PATCH return other user's rental | Status 404, rental status unchanged |
| 04 | Authorization | `test_auth_04_owner_can_view_own_rental` | GET own rental | Status 200, rental data returned |
| 05 | Authorization | `test_auth_05_owner_can_cancel_own_rental` | PATCH cancel own pending rental | Status 200, `status == 'cancelled'` |
| 06 | Authorization | `test_auth_06_owner_can_return_own_rental` | PATCH return own active rental | Status 200, `status == 'completed'` |
| 07 | Authorization | `test_auth_07_unauthenticated_user_rejected` | No token provided | Status 401 |
| 08 | Authorization | `test_auth_08_nonexistent_rental_returns_404` | Valid user, non-existent rental ID | Status 404 (no info leak) |

**Key test example (test 01 — cross-user access):**

```javascript
it('test_auth_01_user_a_cannot_view_user_b_rental', async () => {
  const userB = await registerUser({ email: `b_${Date.now()}@test.com` });
  const tokenB = await loginUser(userB);
  const equip = await createEquipment({ total_quantity: 2 });

  const bookRes = await request(app).post('/api/v1/rentals').send({
    equipment_id: equip._id, start_date: futureDate(1),
    delivery_date: futureDate(1), end_date: futureDate(11)
  }).set('Authorization', `Bearer ${tokenB}`);

  const res = await request(app)
    .get(`/api/v1/rentals/${bookRes.body._id}`)
    .set('Authorization', `Bearer ${tokenA}`);
  expect(res.status).to.equal(404);
});
```

---

#### Independence

Only touches rental route middleware and controller query pattern. Doesn't affect pricing, availability, caching, coupon validation, maintenance, payment, or features.

---

### Bug 8 (Hard): Concurrent Booking Exceeds Equipment Quantity — TOCTOU (Time-of-Check to Time-of-Use) Race Condition

**Time:** ~45-60 min | **Area:** Concurrency / Transactions | **Fix Size:** ~45 lines
**Files:** `src/services/rental.service.js` + `src/services/availability.service.js`
**Validates:** Understanding of TOCTOU race conditions, MongoDB transactions, error handling, and distributed system consistency

#### Description

Rental creation uses a **read-then-write** pattern: (1) count active rentals, (2) check count < total_quantity, (3) create rental. Under concurrent load, multiple requests all read the same availability count before any writes complete. All pass the check, all create rentals — exceeding the physical unit count. This is the classic TOCTOU vulnerability, the most commonly reported booking system bug.

The fix requires wrapping the entire check-then-create flow in a MongoDB transaction (or implementing an alternative atomic reservation pattern), with proper error handling for write conflicts and transaction retries.

#### Symptom

Equipment with 1 unit. Five concurrent booking requests all succeed. Five customers expect the same piece of equipment.

#### Buggy Code (`services/rental.service.js`)

```javascript
async function createRental(userId, data) {
  const equipment = await Equipment.findOneActive({ _id: data.equipment_id });
  if (!equipment) throw new AppError('Equipment not found', 404);

  // Step 1: READ — check availability (NOT atomic with Step 2)
  const available = await availabilityService.getAvailableUnits(
    data.equipment_id, data.delivery_date, data.end_date
  );
  if (available <= 0) {
    throw new AppError('Equipment is not available for the requested period', 400);
  }

  // Step 2: WRITE — create rental (concurrent readers all passed Step 1)
  const rentalDays = Math.ceil(
    (new Date(data.end_date) - new Date(data.delivery_date)) / DAY_MS
  );
  const estimatedCost = calculateEstimatedCost(
    rentalDays, equipment.daily_rate, equipment.weekly_rate
  );

  const rental = await Rental.create({
    user_id: userId,
    equipment_id: data.equipment_id,
    start_date: data.start_date,
    delivery_date: data.delivery_date,
    end_date: data.end_date,
    status: 'pending',
    daily_rate: equipment.daily_rate,
    weekly_rate: equipment.weekly_rate,
    deposit_amount: estimatedCost * 0.20
  });

  return rental;
}
```

#### Solution Code (MongoDB Transaction)

```javascript
async function createRental(userId, data) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const equipment = await Equipment.findOneActive({ _id: data.equipment_id })
      .session(session);
    if (!equipment) throw new AppError('Equipment not found', 404);

    // Count within transaction — reads are isolated from concurrent writes
    const rentedUnits = await Rental.countDocuments({
      equipment_id: data.equipment_id,
      status: { $in: ['pending', 'active'] },
      delivery_date: { $lt: new Date(data.end_date) },
      end_date: { $gt: new Date(data.delivery_date) },
      deleted_at: null
    }).session(session);

    const maintenanceAgg = await MaintenanceRecord.aggregate([
      {
        $match: {
          equipment_id: equipment._id,
          status: { $in: ['scheduled', 'in_progress'] },
          start_date: { $lt: new Date(data.end_date) },
          end_date: { $gt: new Date(data.delivery_date) },
          deleted_at: null
        }
      },
      { $group: { _id: null, total: { $sum: '$units_affected' } } }
    ]).session(session);
    const maintenanceUnits = maintenanceAgg[0]?.total || 0;

    const available = equipment.total_quantity - rentedUnits - maintenanceUnits;
    if (available <= 0) {
      throw new AppError('Equipment is not available for the requested period', 409);
    }

    const rentalDays = Math.ceil(
      (new Date(data.end_date) - new Date(data.delivery_date)) / DAY_MS
    );
    const estimatedCost = calculateEstimatedCost(
      rentalDays, equipment.daily_rate, equipment.weekly_rate
    );

    const [rental] = await Rental.create([{
      user_id: userId,
      equipment_id: data.equipment_id,
      start_date: data.start_date,
      delivery_date: data.delivery_date,
      end_date: data.end_date,
      status: 'pending',
      daily_rate: equipment.daily_rate,
      weekly_rate: equipment.weekly_rate,
      deposit_amount: estimatedCost * 0.20
    }], { session });

    await session.commitTransaction();
    return rental;
  } catch (error) {
    await session.abortTransaction();
    if (error instanceof AppError) throw error;
    if (error.code === 112) { // WriteConflict
      throw new AppError('Booking conflict — please try again', 409);
    }
    throw error;
  } finally {
    session.endSession();
  }
}
```

> **Note:** Multiple valid approaches — MongoDB transactions (above), distributed locks via Redis (`SETNX`), optimistic concurrency with version fields, or atomic `findOneAndUpdate` with condition checks. Any approach preventing overbooking is acceptable.

#### Test Cases (10)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_equipment_not_found` | Book non-existent equipment | Status 404 |
| 02 | Validation | `test_validation_02_end_date_before_start` | Invalid date range | Status 400 |
| 03 | Validation | `test_validation_03_equipment_unavailable` | All units booked, new request | Status 400/409 |
| 04 | Concurrency | `test_concurrency_04_single_unit_five_concurrent_requests` | 1 unit, 5 simultaneous bookings | Exactly 1 succeeds, DB has 1 rental |
| 05 | Concurrency | `test_concurrency_05_multi_unit_concurrent_requests` | 3 units, 6 simultaneous bookings | Exactly 3 succeed, DB has 3 rentals |
| 06 | Concurrency | `test_concurrency_06_no_overbooking_verified_in_db` | After concurrent burst, verify DB count | `Rental.countDocuments() == total_quantity` |
| 07 | Logic | `test_logic_07_sequential_bookings_work_normally` | Book one at a time, within capacity | All succeed |
| 08 | Logic | `test_logic_08_non_overlapping_periods_allowed` | Same equipment, different dates | Both succeed |
| 09 | Error | `test_error_09_failed_booking_does_not_block_future` | First fails (unavailable), later succeeds (after cancellation) | Second booking succeeds |
| 10 | Response | `test_response_10_successful_booking_has_required_fields` | Check booking response shape | All required fields present |

**Key test example (test 04 — the race condition):**

```javascript
it('test_concurrency_04_single_unit_five_concurrent', async () => {
  const equip = await createEquipment({ total_quantity: 1 });
  const rentalData = {
    equipment_id: equip._id.toString(),
    start_date: futureDate(1), delivery_date: futureDate(1),
    end_date: futureDate(11)
  };

  const results = await Promise.all(
    Array(5).fill(null).map(() =>
      request(app).post('/api/v1/rentals')
        .send(rentalData)
        .set('Authorization', `Bearer ${token}`)
    )
  );

  const successes = results.filter(r => r.status === 201);
  expect(successes).to.have.lengthOf(1);

  const rentalCount = await Rental.countDocuments({
    equipment_id: equip._id, deleted_at: null
  });
  expect(rentalCount).to.equal(1);
});
```

---

#### Independence

Touches the rental creation flow's transaction wrapper. Doesn't affect what availability calculates (Bug 2), sanitization (Bug 3), coupon logic (Bug 4), cache (Bug 5), maintenance validation (Bug 6), ownership (Bug 7), payment (Bug 9), or cancellation (Bug 10).

---

### Bug 9 (Hard): Payment Processing Job Not Idempotent — Duplicate Charges on Retry with No Recovery

**Time:** ~45-60 min | **Area:** Distributed Systems / Async Processing | **Fix Size:** ~45 lines
**Files:** `src/jobs/payment.processor.js` + `src/services/payment.service.js`
**Validates:** Understanding of job queue reliability, idempotency patterns, atomic upserts, and failure recovery in distributed systems

#### Description

After rental return, a Bull job processes the final payment. The job creates a `Payment` record and "charges" the customer. If the job fails after creating the record but before acknowledging completion, Bull retries it. The retry creates a **second** `Payment` record because: (1) the `idempotency_key` uses `Date.now()`, making it unique every attempt, (2) there's no check for existing payments before creating, (3) failed payments aren't reconciled on retry.

The `Payment` model has a unique `idempotency_key` field designed for this purpose — but it's being misused with non-deterministic values. This is a textbook idempotency violation in async job processing (ref: Stripe's idempotency documentation, AWS Lambda retry best practices).

#### Symptom

Customer charged twice for the same rental return. Database has 2+ Payment records for the same rental with `type: 'final'`, each with different `idempotency_key` values. Finance reports show inflated revenue.

#### Buggy Code (`jobs/payment.processor.js`)

```javascript
async function processPayment(job) {
  const { rentalId, amount, type } = job.data;

  const payment = await Payment.create({
    rental_id: rentalId,
    amount: amount,
    type: type,
    status: 'processing',
    idempotency_key: `${rentalId}_${type}_${Date.now()}` // Non-deterministic!
  });

  try {
    await processExternalPayment(payment);
    payment.status = 'completed';
    payment.processed_at = new Date();
    await payment.save();
  } catch (err) {
    payment.status = 'failed';
    await payment.save();
    throw err; // Bull retries → creates ANOTHER record
  }

  return payment;
}
```

#### Solution Code

```javascript
async function processPayment(job) {
  const { rentalId, amount, type } = job.data;
  const idempotencyKey = `${rentalId}_${type}`; // Deterministic — same on every retry

  // Check for existing payment (idempotency guard)
  const existing = await Payment.findOne({ idempotency_key: idempotencyKey });
  if (existing && existing.status === 'completed') {
    return existing; // Already processed — idempotent return
  }

  // Atomic upsert: only one processor can create the record
  const payment = await Payment.findOneAndUpdate(
    { idempotency_key: idempotencyKey },
    {
      $setOnInsert: {
        rental_id: rentalId,
        amount: amount,
        type: type,
        status: 'processing',
        idempotency_key: idempotencyKey
      }
    },
    { upsert: true, new: true }
  );

  // If another worker already completed this, return early
  if (payment.status === 'completed') {
    return payment;
  }

  // Reset failed status for retry
  if (payment.status === 'failed') {
    payment.status = 'processing';
    payment.error_message = null;
    await payment.save();
  }

  try {
    await processExternalPayment(payment);
    payment.status = 'completed';
    payment.processed_at = new Date();
    await payment.save();

    // Update rental payment status
    await Rental.findByIdAndUpdate(rentalId, {
      $set: { payment_status: 'paid' }
    });
  } catch (err) {
    payment.status = 'failed';
    payment.error_message = err.message;
    await payment.save();
    throw err; // Bull retries — but next attempt finds the existing record
  }

  return payment;
}
```

#### Test Cases (10)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Idempotency | `test_idempotency_01_no_duplicate_on_retry` | Process same job twice | Only 1 payment record in DB |
| 02 | Idempotency | `test_idempotency_02_completed_payment_returns_same_result` | Retry after success | Returns existing payment, no new record |
| 03 | Recovery | `test_recovery_03_failed_then_retry_succeeds` | First attempt fails, retry succeeds | 1 payment record, status=completed |
| 04 | Recovery | `test_recovery_04_failed_payment_status_updated` | External service fails | Payment status=failed, error_message set |
| 05 | Logic | `test_logic_05_correct_amount_charged` | Process payment for $500 rental | `payment.amount == 500` |
| 06 | Logic | `test_logic_06_rental_payment_status_updated` | Successful payment | `rental.payment_status == 'paid'` |
| 07 | Logic | `test_logic_07_deterministic_idempotency_key` | Check key format | Key is `{rentalId}_{type}` (no timestamp) |
| 08 | Concurrency | `test_concurrency_08_parallel_processing_single_payment` | 3 workers process same job | Only 1 payment record |
| 09 | Edge | `test_edge_09_different_types_create_separate_payments` | Deposit and final for same rental | 2 separate payment records |
| 10 | Edge | `test_edge_10_payment_for_nonexistent_rental` | Invalid rental ID | Appropriate error handling |

**Key test example (test 01 — duplicate prevention):**

```javascript
it('test_idempotency_01_no_duplicate_on_retry', async () => {
  const rental = await createCompletedRental({ total_cost: 500 });
  const jobData = { rentalId: rental._id.toString(), amount: 500, type: 'final' };

  await processPayment({ data: jobData });
  await processPayment({ data: jobData }); // Simulate retry

  const payments = await Payment.find({ rental_id: rental._id, type: 'final' });
  expect(payments).to.have.lengthOf(1);
  expect(payments[0].amount).to.equal(500);
  expect(payments[0].status).to.equal('completed');
});
```

---

#### Independence

Only touches `payment.processor.js` and `payment.service.js`. Doesn't affect rental creation, availability, pricing, caching, auth, ownership, maintenance, or features.

---

### Bug 10 (Hard): Rental Cancellation Doesn't Rollback Side Effects — Orphaned Data Across Models

**Time:** ~45-60 min | **Area:** State Management / Data Integrity | **Fix Size:** ~45 lines
**Files:** `src/services/rental.service.js` (cancelRental function)
**Validates:** Understanding of multi-model state management, lifecycle side effects, data consistency, and the difference between soft-delete and status changes

#### Description

When a rental is cancelled, `cancelRental` does two things: sets `status: 'cancelled'` and `deleted_at: new Date()`. Both are wrong — and it's missing five critical rollback operations:

1. **Coupon usage not decremented:** If a coupon was applied, `current_uses` was incremented at booking — cancellation never decrements it, permanently wasting a redemption
2. **Pending payments not cancelled:** If a deposit payment was queued via Bull, it continues processing — customer gets charged for a cancelled booking
3. **Completed deposit not refunded:** If the deposit was already processed, no refund payment is created
4. **Soft-delete misuse:** Setting `deleted_at` makes the cancelled rental invisible via `findActive()` — customer can't see it in their rental history
5. **Cache not invalidated:** Equipment listing cache still shows reduced availability

This is a systemic issue in rental platforms where the cancel flow is implemented as a simple status change without considering the side effects that occurred during the booking flow (ref: multiple SaaS post-mortems about "orphaned state" after cancellations).

#### Symptom

- Customer cancels, but coupon is "used up" forever
- Customer is charged a deposit for a booking they cancelled
- Cancelled rental vanishes from booking history
- Equipment availability doesn't update after cancellation

#### Buggy Code (`services/rental.service.js`)

```javascript
async function cancelRental(rentalId) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new AppError('Rental not found', 404);

  if (rental.status !== 'pending') {
    throw new AppError('Only pending rentals can be cancelled', 400);
  }

  rental.status = 'cancelled';
  rental.deleted_at = new Date(); // Wrong: treats cancel as delete
  await rental.save();

  return rental;
}
```

#### Solution Code

```javascript
async function cancelRental(rentalId) {
  const rental = await Rental.findOneActive({ _id: rentalId });
  if (!rental) throw new AppError('Rental not found', 404);

  if (rental.status !== 'pending') {
    throw new AppError('Only pending rentals can be cancelled', 400);
  }

  // 1. Rollback coupon usage if a coupon was applied
  if (rental.coupon_id) {
    await Coupon.findByIdAndUpdate(rental.coupon_id, {
      $inc: { current_uses: -1 }
    });
  }

  // 2. Cancel any pending/processing payments
  const pendingPayments = await Payment.find({
    rental_id: rentalId,
    status: { $in: ['pending', 'processing'] },
    deleted_at: null
  });

  for (const payment of pendingPayments) {
    payment.status = 'cancelled';
    await payment.save();
  }

  // 3. If deposit was already completed, create refund
  const completedDeposit = await Payment.findOne({
    rental_id: rentalId,
    type: 'deposit',
    status: 'completed',
    deleted_at: null
  });

  if (completedDeposit) {
    await Payment.create({
      rental_id: rentalId,
      amount: completedDeposit.amount,
      type: 'refund',
      status: 'pending',
      idempotency_key: `${rentalId}_refund_cancel`
    });
  }

  // 4. Update status only — do NOT set deleted_at
  // Cancelled rentals must remain visible in user history
  rental.status = 'cancelled';
  await rental.save();

  // 5. Invalidate equipment cache — availability changed
  await cacheService.invalidateEquipmentCache();

  return rental;
}
```

#### Test Cases (11)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_rental_not_found` | Cancel non-existent rental | Status 404 |
| 02 | Validation | `test_validation_02_only_pending_cancellable` | Cancel an active rental | Status 400, "Only pending" |
| 03 | Coupon | `test_coupon_03_usage_decremented_on_cancel` | Cancel rental with coupon | `coupon.current_uses` decremented back |
| 04 | Coupon | `test_coupon_04_no_coupon_cancel_works` | Cancel rental without coupon | No error, normal cancellation |
| 05 | Payment | `test_payment_05_pending_payments_cancelled` | Cancel rental with pending payment | Payment status=cancelled |
| 06 | Payment | `test_payment_06_completed_deposit_creates_refund` | Cancel rental with completed deposit | Refund payment record created |
| 07 | Visibility | `test_visibility_07_cancelled_rental_not_soft_deleted` | Cancel and check `deleted_at` | `deleted_at == null`, `status == 'cancelled'` |
| 08 | Visibility | `test_visibility_08_cancelled_rental_visible_in_history` | Cancel and list user's rentals | Cancelled rental appears in list |
| 09 | Cache | `test_cache_09_equipment_availability_updated` | Cancel rental, check availability | `available_quantity` reflects freed unit |
| 10 | Response | `test_response_10_cancel_returns_updated_rental` | Check response shape | `status == 'cancelled'`, all fields present |
| 11 | Edge | `test_edge_11_double_cancel_rejected` | Cancel same rental twice | Second attempt returns 400 |

**Key test example (test 03 — coupon rollback):**

```javascript
it('test_coupon_03_usage_decremented_on_cancel', async () => {
  const coupon = await createCoupon({
    code: 'CANCEL_TEST', max_uses: 10, current_uses: 5,
    discount_type: 'percentage', discount_value: 10
  });
  const equip = await createEquipment({ total_quantity: 2 });

  const bookRes = await request(app).post('/api/v1/rentals').send({
    equipment_id: equip._id, start_date: futureDate(1),
    delivery_date: futureDate(1), end_date: futureDate(11),
    coupon_code: 'CANCEL_TEST'
  }).set('Authorization', `Bearer ${token}`);

  let updatedCoupon = await Coupon.findById(coupon._id);
  expect(updatedCoupon.current_uses).to.equal(6); // Incremented at booking

  await request(app)
    .patch(`/api/v1/rentals/${bookRes.body._id}/cancel`)
    .set('Authorization', `Bearer ${token}`);

  updatedCoupon = await Coupon.findById(coupon._id);
  expect(updatedCoupon.current_uses).to.equal(5); // Decremented back
});
```

#### Independence

Touches the cancellation flow only. Bug 4 is about coupon VALIDATION at booking time — Bug 10 is about ROLLBACK at cancellation. Bug 5 is about cache KEY DESIGN — Bug 10 just calls the existing invalidation function. Doesn't affect pricing, availability, auth, sanitization, ownership middleware, maintenance, or features.

---


## 6. Feature Candidates (6)

> **Purpose:** Review all 6 candidates and select the desired number (e.g., 3 features). Each is a standalone HackerRank question (codebase-style). Each requires implementing a **complete endpoint** with validation, business logic, and response formatting — following the existing codebase patterns.
>
> **Test structure:** Each question has **multiple test cases** (7-12) covering validation, core logic, edge cases, and response structure.

### Feature Candidate Overview

| # | Difficulty | Time | Title | Area | Implementation Size | Tests |
|---|-----------|------|-------|------|-------------------|-------|
| 1 | Easy | ~20-30 min | Equipment search by keyword | Query / Regex | ~20-25 lines | 7 |
| 2 | Easy | ~20-30 min | Category equipment summary | Aggregation / Query | ~25-30 lines | 8 |
| 3 | Medium | ~30-45 min | Rental cost estimator | Business Logic / Pricing | ~30-40 lines | 10 |
| 4 | Medium | ~30-45 min | Rental extension with repricing | Business Logic / Conflict Detection | ~35-45 lines | 10 |
| 5 | Hard | ~45-60 min | Equipment utilization report | Aggregation / Date Overlap | ~45-55 lines | 12 |
| 6 | Hard | ~45-60 min | Revenue analytics with grouping | Aggregation Pipeline / Multi-Dimension | ~50-60 lines | 11 |

---

### Feature 1 (Easy): Equipment Search by Keyword

**Time:** ~20-30 min | **Area:** Query / Regex | **Implementation Size:** ~20-25 lines
**Files:** `src/features/equipment_search/controller.js` + `src/features/equipment_search/routes.js`
**Validates:** Ability to write MongoDB regex queries, handle case-insensitive matching, and follow existing codebase patterns

#### Description

Implement a public search endpoint that finds equipment by keyword. The search should match against both `name` and `manufacturer` fields using case-insensitive partial matching. Return matching active (non-deleted) equipment with a count. The route is already registered but the handler returns a placeholder response.

This is a common "implement a search endpoint" task — candidates must understand MongoDB regex queries (`$regex` with `$options: 'i'`), the `$or` operator for multi-field matching, and the existing soft-delete pattern (`findActive()`).

#### Endpoint

```
GET /api/v1/equipment/search?q=<keyword>
Auth: No (public)
```

#### Stub Code (`features/equipment_search/controller.js`)

```javascript
async function searchEquipment(req, res) {
  /* YOUR CODE HERE */
  return res.json({ results: [], count: 0 });
}
```

#### Solution Code

```javascript
async function searchEquipment(req, res) {
  const { q } = req.query;

  if (!q || q.trim() === '') {
    return res.status(400).json({ error: 'search query is required' });
  }

  const searchRegex = new RegExp(q.trim(), 'i');

  const results = await Equipment.findActive({
    $or: [
      { name: { $regex: searchRegex } },
      { manufacturer: { $regex: searchRegex } }
    ]
  }).select('name category_id daily_rate weekly_rate status manufacturer location total_quantity');

  return res.json({
    results,
    count: results.length
  });
}
```

#### Validation Rules

| # | Condition | Status | Response |
|---|-----------|--------|----------|
| 1 | Missing or empty `q` | 400 | `{"error": "search query is required"}` |
| 2 | No results found | 200 | `{"results": [], "count": 0}` |

#### Response Format

```json
{
  "results": [
    {
      "_id": "ObjectId",
      "name": "CAT 320 Excavator",
      "category_id": "ObjectId",
      "daily_rate": 450.0,
      "weekly_rate": 2500.0,
      "status": "available",
      "manufacturer": "Caterpillar",
      "location": "Warehouse A",
      "total_quantity": 3
    }
  ],
  "count": 1
}
```

#### Test Cases (7)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_missing_query_param` | `GET /equipment/search` (no `q`) | Status 400, "search query is required" |
| 02 | Validation | `test_validation_02_empty_query_param` | `GET /equipment/search?q=` | Status 400, "search query is required" |
| 03 | Search | `test_search_03_match_by_name` | `q=excavator` (2 excavators in DB) | `count == 2`, results contain both |
| 04 | Search | `test_search_04_match_by_manufacturer` | `q=komatsu` | `count == 1`, case-insensitive match |
| 05 | Search | `test_search_05_partial_name_match` | `q=CAT` matches "CAT 320" and "CAT D6" | `count == 2` |
| 06 | Search | `test_search_06_no_results` | `q=nonexistent` | Status 200, `count == 0`, empty results |
| 07 | Response | `test_response_07_result_fields` | Check result object shape | Each result has `_id`, `name`, `category_id`, `daily_rate`, `status`, `manufacturer`, `location` |

**Key test example (test 05 — partial match):**

```javascript
it('test_search_05_partial_name_match', async () => {
  await createEquipment({ name: 'CAT 320 Excavator', manufacturer: 'Caterpillar' });
  await createEquipment({ name: 'CAT D6 Bulldozer', manufacturer: 'Caterpillar' });
  await createEquipment({ name: 'Komatsu PC200', manufacturer: 'Komatsu' });

  const res = await request(app)
    .get('/api/v1/equipment/search')
    .query({ q: 'CAT' });

  expect(res.status).to.equal(200);
  expect(res.body.count).to.equal(2);
  const names = res.body.results.map(r => r.name);
  expect(names).to.include('CAT 320 Excavator');
  expect(names).to.include('CAT D6 Bulldozer');
});
```

#### Independence

Only touches `features/equipment_search/`. Doesn't interact with rental creation, return processing, pricing, auth, caching, payment, maintenance, or any bug code path.

---

### Feature 2 (Easy): Category Equipment Summary

**Time:** ~20-30 min | **Area:** Aggregation / Query | **Implementation Size:** ~25-30 lines
**Files:** `src/features/category_summary/controller.js` + `src/features/category_summary/routes.js`
**Validates:** Ability to write cross-collection queries, compute aggregated statistics, and handle edge cases (empty categories)

#### Description

Implement an endpoint that returns a summary of equipment for a given category: total equipment types, total units, available units, average daily rate, and average weekly rate. This requires querying the Equipment collection filtered by category, computing aggregates, and also checking current availability (subtracting active rentals and maintenance).

Candidates must understand MongoDB aggregation (`$group`, `$avg`, `$sum`), cross-collection data composition, and the availability computation pattern used elsewhere in the codebase.

#### Endpoint

```
GET /api/v1/categories/:id/summary
Auth: No (public)
```

#### Stub Code (`features/category_summary/controller.js`)

```javascript
async function getCategorySummary(req, res) {
  /* YOUR CODE HERE */
  return res.json({});
}
```

#### Solution Code

```javascript
async function getCategorySummary(req, res) {
  const category = await Category.findOneActive({ _id: req.params.id });
  if (!category) {
    return res.status(404).json({ error: 'category does not exist' });
  }

  const equipment = await Equipment.findActive({ category_id: category._id });

  if (equipment.length === 0) {
    return res.json({
      category_id: category._id,
      category_name: category.name,
      equipment_count: 0,
      total_units: 0,
      available_units: 0,
      avg_daily_rate: 0,
      avg_weekly_rate: 0
    });
  }

  const totalUnits = equipment.reduce((sum, e) => sum + e.total_quantity, 0);
  const avgDailyRate = equipment.reduce((sum, e) => sum + e.daily_rate, 0) / equipment.length;
  const avgWeeklyRate = equipment.reduce((sum, e) => sum + e.weekly_rate, 0) / equipment.length;

  // Calculate total available units across all equipment in category
  let availableUnits = 0;
  for (const equip of equipment) {
    const rentedUnits = await Rental.countActive({
      equipment_id: equip._id,
      status: { $in: ['pending', 'active'] }
    });
    const maintenanceAgg = await MaintenanceRecord.aggregate([
      {
        $match: {
          equipment_id: equip._id,
          status: { $in: ['scheduled', 'in_progress'] },
          deleted_at: null
        }
      },
      { $group: { _id: null, total: { $sum: '$units_affected' } } }
    ]);
    const maintenanceUnits = maintenanceAgg[0]?.total || 0;
    availableUnits += Math.max(0, equip.total_quantity - rentedUnits - maintenanceUnits);
  }

  return res.json({
    category_id: category._id,
    category_name: category.name,
    equipment_count: equipment.length,
    total_units: totalUnits,
    available_units: availableUnits,
    avg_daily_rate: Math.round(avgDailyRate * 100) / 100,
    avg_weekly_rate: Math.round(avgWeeklyRate * 100) / 100
  });
}
```

#### Validation Rules

| # | Condition | Status | Response |
|---|-----------|--------|----------|
| 1 | Category not found | 404 | `{"error": "category does not exist"}` |

#### Response Format

```json
{
  "category_id": "ObjectId",
  "category_name": "Excavators",
  "equipment_count": 4,
  "total_units": 12,
  "available_units": 8,
  "avg_daily_rate": 325.0,
  "avg_weekly_rate": 1750.0
}
```

#### Test Cases (8)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_category_not_found` | Non-existent category ID | Status 404, "category does not exist" |
| 02 | Validation | `test_validation_02_invalid_category_id` | Malformed ID | Status 400 or 404 |
| 03 | Summary | `test_summary_03_empty_category` | Category with no equipment | `equipment_count == 0`, `total_units == 0`, `available_units == 0` |
| 04 | Summary | `test_summary_04_basic_counts` | Category with 3 equipment types, varying quantities | Correct `equipment_count` and `total_units` |
| 05 | Summary | `test_summary_05_average_rates` | Equipment with different rates | `avg_daily_rate` and `avg_weekly_rate` correctly averaged |
| 06 | Summary | `test_summary_06_available_units_subtract_rentals` | Some units rented | `available_units < total_units` |
| 07 | Summary | `test_summary_07_available_units_subtract_maintenance` | Some units in maintenance | `available_units` reflects maintenance |
| 08 | Response | `test_response_08_contains_all_fields` | Check response shape | All 7 fields present with correct types |

**Key test example (test 06 — availability computation):**

```javascript
it('test_summary_06_available_units_subtract_rentals', async () => {
  const cat = await createCategory({ name: 'Excavators' });
  const equip1 = await createEquipment({
    category_id: cat._id, name: 'CAT 320', total_quantity: 3, daily_rate: 100, weekly_rate: 500
  });
  const equip2 = await createEquipment({
    category_id: cat._id, name: 'Komatsu PC200', total_quantity: 2, daily_rate: 150, weekly_rate: 700
  });

  // Rent 2 units of equip1
  await createRentalDirectly({ equipment_id: equip1._id, status: 'active' });
  await createRentalDirectly({ equipment_id: equip1._id, status: 'pending' });

  const res = await request(app).get(`/api/v1/categories/${cat._id}/summary`);

  expect(res.status).to.equal(200);
  expect(res.body.equipment_count).to.equal(2);
  expect(res.body.total_units).to.equal(5);     // 3 + 2
  expect(res.body.available_units).to.equal(3);  // (3-2) + 2 = 3
});
```

#### Independence

Only touches `features/category_summary/`. Doesn't interact with rental flow, pricing, auth, caching, payment, maintenance scheduling, or any bug code path.

---

### Feature 3 (Medium): Rental Cost Estimator

**Time:** ~30-45 min | **Area:** Business Logic / Pricing | **Implementation Size:** ~30-40 lines
**Files:** `src/features/rental_cost_estimator/controller.js` + `src/features/rental_cost_estimator/routes.js`
**Validates:** Understanding of tiered pricing algorithms, date arithmetic, multi-step validation, and the business domain model

#### Description

Implement a "preview" endpoint that calculates the estimated cost for renting equipment over a date range, WITHOUT creating a booking. This helps customers see the cost breakdown before committing. The pricing uses the same tiered model: weekly rate for full weeks (>=7 days), daily rate for remaining days. The endpoint also calculates the required deposit (20% of estimated cost) and checks that the equipment is available.

Candidates must implement: date validation, duration calculation, tiered pricing logic, deposit computation, availability checking, and a well-structured response.

#### Endpoint

```
GET /api/v1/equipment/:id/estimate?start_date=<ISO8601>&end_date=<ISO8601>
Auth: Yes (Bearer token)
```

#### Stub Code (`features/rental_cost_estimator/controller.js`)

```javascript
async function estimateCost(req, res) {
  const equipment = await Equipment.findOneActive({ _id: req.params.id });
  if (!equipment) {
    return res.status(404).json({ error: 'equipment does not exist' });
  }

  /* YOUR CODE HERE */
  return res.json({});
}
```

#### Solution Code

```javascript
async function estimateCost(req, res) {
  const equipment = await Equipment.findOneActive({ _id: req.params.id });
  if (!equipment) {
    return res.status(404).json({ error: 'equipment does not exist' });
  }

  const { start_date, end_date } = req.query;
  if (!start_date || !end_date) {
    return res.status(400).json({ error: 'start_date and end_date are required' });
  }

  const startDate = new Date(start_date);
  const endDate = new Date(end_date);

  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    return res.status(400).json({ error: 'invalid date format' });
  }

  if (endDate <= startDate) {
    return res.status(400).json({ error: 'end_date must be after start_date' });
  }

  // Check availability
  const available = await availabilityService.getAvailableUnits(
    equipment._id, startDate, endDate
  );
  if (available <= 0) {
    return res.status(400).json({ error: 'equipment is not available for rental' });
  }

  const DAY_MS = 1000 * 60 * 60 * 24;
  const rentalDays = Math.ceil((endDate - startDate) / DAY_MS);

  let estimatedCost;
  if (rentalDays >= 7) {
    const fullWeeks = Math.floor(rentalDays / 7);
    const remainingDays = rentalDays % 7;
    estimatedCost = (fullWeeks * equipment.weekly_rate) + (remainingDays * equipment.daily_rate);
  } else {
    estimatedCost = rentalDays * equipment.daily_rate;
  }

  const depositRequired = Math.round(estimatedCost * 0.20 * 100) / 100;

  return res.json({
    equipment_id: equipment._id,
    equipment_name: equipment.name,
    start_date: startDate.toISOString(),
    end_date: endDate.toISOString(),
    rental_days: rentalDays,
    daily_rate: equipment.daily_rate,
    weekly_rate: equipment.weekly_rate,
    estimated_cost: estimatedCost,
    deposit_required: depositRequired
  });
}
```

#### Validation Rules

| # | Condition | Status | Response |
|---|-----------|--------|----------|
| 1 | Equipment not found | 404 | `{"error": "equipment does not exist"}` |
| 2 | Missing start_date or end_date | 400 | `{"error": "start_date and end_date are required"}` |
| 3 | Invalid date format | 400 | `{"error": "invalid date format"}` |
| 4 | end_date <= start_date | 400 | `{"error": "end_date must be after start_date"}` |
| 5 | Equipment not available | 400 | `{"error": "equipment is not available for rental"}` |

#### Response Format

```json
{
  "equipment_id": "ObjectId",
  "equipment_name": "CAT 320 Excavator",
  "start_date": "2024-03-01T00:00:00.000Z",
  "end_date": "2024-03-15T00:00:00.000Z",
  "rental_days": 14,
  "daily_rate": 100.0,
  "weekly_rate": 500.0,
  "estimated_cost": 1000.0,
  "deposit_required": 200.0
}
```

#### Test Cases (10)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_equipment_not_found` | Non-existent equipment ID | Status 404, "equipment does not exist" |
| 02 | Validation | `test_validation_02_missing_dates` | No start_date or end_date | Status 400, "start_date and end_date are required" |
| 03 | Validation | `test_validation_03_invalid_date_format` | Malformed date string | Status 400, "invalid date format" |
| 04 | Validation | `test_validation_04_end_before_start` | end_date <= start_date | Status 400, "end_date must be after start_date" |
| 05 | Validation | `test_validation_05_equipment_not_available` | All units booked or in maintenance | Status 400, "equipment is not available" |
| 06 | Pricing | `test_pricing_06_short_rental_daily_rate` | 3-day rental at $100/day | `estimated_cost == 300`, `deposit_required == 60` |
| 07 | Pricing | `test_pricing_07_weekly_tier_full_weeks` | 14-day rental = 2 weeks | `estimated_cost == 1000` (2 x $500) |
| 08 | Pricing | `test_pricing_08_mixed_weeks_and_days` | 10-day rental = 1 week + 3 days | `estimated_cost == 800` ($500 + 3 x $100) |
| 09 | Pricing | `test_pricing_09_single_day_rental` | 1-day estimate | `estimated_cost == daily_rate`, `deposit_required == daily_rate * 0.2` |
| 10 | Response | `test_response_10_contains_all_fields` | Check response shape | All 9 fields present with correct types |

**Key test example (test 08 — mixed tier pricing):**

```javascript
it('test_pricing_08_mixed_weeks_and_days', async () => {
  const equip = await createEquipment({
    daily_rate: 100, weekly_rate: 500, total_quantity: 2
  });

  const res = await request(app)
    .get(`/api/v1/equipment/${equip._id}/estimate`)
    .query({
      start_date: '2024-03-01T00:00:00Z',
      end_date: '2024-03-11T00:00:00Z' // 10 days
    })
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).to.equal(200);
  expect(res.body.rental_days).to.equal(10);
  // 10 days = 1 week ($500) + 3 days ($100 x 3 = $300) = $800
  expect(res.body.estimated_cost).to.equal(800);
  expect(res.body.deposit_required).to.equal(160); // $800 x 0.20
});
```

#### Independence

Only touches `features/rental_cost_estimator/`. Read-only endpoint — doesn't create bookings, modify state, or interact with caching, payment, auth middleware, or any bug code path.

---

### Feature 4 (Medium): Rental Extension with Repricing

**Time:** ~30-45 min | **Area:** Business Logic / Conflict Detection | **Implementation Size:** ~35-45 lines
**Files:** `src/features/rental_extension/controller.js` + `src/features/rental_extension/routes.js`
**Validates:** Understanding of stateful business operations — extending an existing rental requires conflict detection, pricing recalculation, and transactional updates

#### Description

Implement an endpoint that extends an active rental to a new end date. This is a common real-world operation — customers often need equipment longer than originally planned. The extension must: verify the rental is active and belongs to the user, check that no other bookings or maintenance conflict with the extended period, **recalculate the total pricing** for the full new duration (since extending from 5 to 10 days may cross a pricing tier boundary — daily → weekly), update the deposit accordingly, and save all changes atomically.

This is harder than it looks because the repricing must use the full new duration, not just the extension days. A 5-day rental extended to 10 days should be priced as a 10-day rental (1 week + 3 days), not as 5-day + 5-day.

#### Endpoint

```
PATCH /api/v1/rentals/:id/extend
Auth: Yes (Bearer token)
Body: { "new_end_date": "ISO8601" }
```

#### Stub Code (`features/rental_extension/controller.js`)

```javascript
async function extendRental(req, res) {
  const rental = await Rental.findOneActive({
    _id: req.params.id,
    user_id: req.user.id
  });
  if (!rental) {
    return res.status(404).json({ error: 'rental not found' });
  }

  /* YOUR CODE HERE */
  return res.json({});
}
```

#### Solution Code

```javascript
async function extendRental(req, res) {
  const rental = await Rental.findOneActive({
    _id: req.params.id,
    user_id: req.user.id
  });
  if (!rental) {
    return res.status(404).json({ error: 'rental not found' });
  }

  if (rental.status !== 'active') {
    return res.status(400).json({ error: 'only active rentals can be extended' });
  }

  const { new_end_date } = req.body;
  if (!new_end_date) {
    return res.status(400).json({ error: 'new_end_date is required' });
  }

  const newEndDate = new Date(new_end_date);
  if (isNaN(newEndDate.getTime())) {
    return res.status(400).json({ error: 'invalid date format' });
  }

  if (newEndDate <= rental.end_date) {
    return res.status(400).json({ error: 'new_end_date must be after current end_date' });
  }

  // Check availability for the extension window (current end_date to new_end_date)
  const rentedUnits = await Rental.countActive({
    equipment_id: rental.equipment_id,
    _id: { $ne: rental._id }, // Exclude current rental
    status: { $in: ['pending', 'active'] },
    delivery_date: { $lt: newEndDate },
    end_date: { $gt: rental.end_date }
  });

  const maintenanceAgg = await MaintenanceRecord.aggregate([
    {
      $match: {
        equipment_id: rental.equipment_id,
        status: { $in: ['scheduled', 'in_progress'] },
        start_date: { $lt: newEndDate },
        end_date: { $gt: rental.end_date },
        deleted_at: null
      }
    },
    { $group: { _id: null, total: { $sum: '$units_affected' } } }
  ]);
  const maintenanceUnits = maintenanceAgg[0]?.total || 0;

  const equipment = await Equipment.findOneActive({ _id: rental.equipment_id });
  const totalCommitted = rentedUnits + maintenanceUnits + 1; // +1 for this rental
  if (totalCommitted > equipment.total_quantity) {
    return res.status(409).json({ error: 'equipment is not available for the extended period' });
  }

  // Recalculate pricing for FULL new duration
  const DAY_MS = 1000 * 60 * 60 * 24;
  const newRentalDays = Math.ceil((newEndDate - rental.delivery_date) / DAY_MS);

  let newEstimatedCost;
  if (newRentalDays >= 7) {
    const fullWeeks = Math.floor(newRentalDays / 7);
    const remainingDays = newRentalDays % 7;
    newEstimatedCost = (fullWeeks * rental.weekly_rate) + (remainingDays * rental.daily_rate);
  } else {
    newEstimatedCost = newRentalDays * rental.daily_rate;
  }

  const newDeposit = Math.round(newEstimatedCost * 0.20 * 100) / 100;
  const oldEndDate = rental.end_date;

  rental.end_date = newEndDate;
  rental.deposit_amount = newDeposit;
  await rental.save();

  return res.json({
    _id: rental._id,
    previous_end_date: oldEndDate.toISOString(),
    new_end_date: newEndDate.toISOString(),
    previous_rental_days: Math.ceil((oldEndDate - rental.delivery_date) / DAY_MS),
    new_rental_days: newRentalDays,
    estimated_cost: newEstimatedCost,
    deposit_amount: newDeposit,
    status: rental.status
  });
}
```

#### Validation Rules

| # | Condition | Status | Response |
|---|-----------|--------|----------|
| 1 | Rental not found or not owned by user | 404 | `{"error": "rental not found"}` |
| 2 | Rental not in `active` status | 400 | `{"error": "only active rentals can be extended"}` |
| 3 | Missing `new_end_date` | 400 | `{"error": "new_end_date is required"}` |
| 4 | Invalid date format | 400 | `{"error": "invalid date format"}` |
| 5 | `new_end_date <= current end_date` | 400 | `{"error": "new_end_date must be after current end_date"}` |
| 6 | Equipment not available for extended period | 409 | `{"error": "equipment is not available for the extended period"}` |

#### Response Format

```json
{
  "_id": "ObjectId",
  "previous_end_date": "2024-03-11T00:00:00.000Z",
  "new_end_date": "2024-03-18T00:00:00.000Z",
  "previous_rental_days": 10,
  "new_rental_days": 17,
  "estimated_cost": 1400.0,
  "deposit_amount": 280.0,
  "status": "active"
}
```

#### Test Cases (10)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_rental_not_found` | Non-existent rental ID | Status 404 |
| 02 | Validation | `test_validation_02_not_owner` | Extend other user's rental | Status 404 |
| 03 | Validation | `test_validation_03_not_active` | Extend pending rental | Status 400, "only active" |
| 04 | Validation | `test_validation_04_missing_new_end_date` | No body payload | Status 400, "new_end_date is required" |
| 05 | Validation | `test_validation_05_date_not_after_current` | `new_end_date <= end_date` | Status 400, "must be after" |
| 06 | Conflict | `test_conflict_06_another_booking_blocks_extension` | Other rental in extension window | Status 409, "not available" |
| 07 | Pricing | `test_pricing_07_extension_crosses_weekly_tier` | 5-day rental extended to 10 days | Repriced as 10-day (1 week + 3 days), not 5+5 |
| 08 | Pricing | `test_pricing_08_extension_within_same_tier` | 3-day rental extended to 5 days | Still daily rate pricing |
| 09 | Logic | `test_logic_09_deposit_recalculated` | Extension changes deposit | `deposit_amount` matches new estimated cost x 0.20 |
| 10 | Response | `test_response_10_contains_required_fields` | Check response shape | All fields present including `previous_end_date`, `new_end_date`, `previous_rental_days`, `new_rental_days` |

**Key test example (test 07 — tier crossing):**

```javascript
it('test_pricing_07_extension_crosses_weekly_tier', async () => {
  const equip = await createEquipment({
    daily_rate: 100, weekly_rate: 500, total_quantity: 2
  });
  // Create a 5-day active rental (daily tier)
  const rental = await createRentalDirectly({
    equipment_id: equip._id, user_id: user._id,
    delivery_date: new Date('2024-03-01T00:00:00Z'),
    end_date: new Date('2024-03-06T00:00:00Z'), // 5 days
    status: 'active', daily_rate: 100, weekly_rate: 500
  });

  // Extend to 10 days
  const res = await request(app)
    .patch(`/api/v1/rentals/${rental._id}/extend`)
    .send({ new_end_date: '2024-03-11T00:00:00Z' })
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).to.equal(200);
  expect(res.body.new_rental_days).to.equal(10);
  // 10 days = 1 week ($500) + 3 days ($300) = $800 (NOT 5x$100 + 5x$100 = $1000)
  expect(res.body.estimated_cost).to.equal(800);
  expect(res.body.deposit_amount).to.equal(160); // $800 x 0.20
});
```

#### Independence

Only touches `features/rental_extension/`. Reads rental and equipment data but the extension logic is entirely self-contained. Doesn't interact with return processing, cancellation, caching, payment processing, or any bug code path.

---

### Feature 5 (Hard): Equipment Utilization Report

**Time:** ~45-60 min | **Area:** Aggregation / Date Overlap | **Implementation Size:** ~45-55 lines
**Files:** `src/features/utilization_report/controller.js` + `src/features/utilization_report/routes.js`
**Validates:** Complex time-based aggregation, date overlap algorithms, multi-source data composition, and handling numerous edge cases

#### Description

Implement an endpoint that calculates utilization statistics for a piece of equipment over a specified date range. This is the kind of report a fleet manager would use to decide whether to buy more units or retire underused equipment.

The challenge is in the **date overlap calculation**: rentals may partially overlap with the report period (start before, end after, or span the entire period). Each rental's contribution must be calculated as the intersection between the rental dates and the report period. Additionally, different rental statuses contribute differently: only completed/active rentals count for utilization days, but only completed rentals contribute to revenue.

#### Endpoint

```
GET /api/v1/equipment/:id/utilization?start_date=<ISO8601>&end_date=<ISO8601>
Auth: Yes (Bearer token)
```

#### Stub Code (`features/utilization_report/controller.js`)

```javascript
async function getUtilizationReport(req, res) {
  const equipment = await Equipment.findOneActive({ _id: req.params.id });
  if (!equipment) {
    return res.status(404).json({ error: 'equipment does not exist' });
  }

  /* YOUR CODE HERE */
  return res.json({});
}
```

#### Solution Code

```javascript
async function getUtilizationReport(req, res) {
  const equipment = await Equipment.findOneActive({ _id: req.params.id });
  if (!equipment) {
    return res.status(404).json({ error: 'equipment does not exist' });
  }

  const { start_date, end_date } = req.query;
  if (!start_date || !end_date) {
    return res.status(400).json({ error: 'start_date and end_date are required' });
  }

  const periodStart = new Date(start_date);
  const periodEnd = new Date(end_date);

  if (isNaN(periodStart.getTime()) || isNaN(periodEnd.getTime())) {
    return res.status(400).json({ error: 'invalid date format' });
  }

  if (periodEnd <= periodStart) {
    return res.status(400).json({ error: 'end_date must be after start_date' });
  }

  const DAY_MS = 1000 * 60 * 60 * 24;
  const totalPeriodDays = Math.ceil((periodEnd - periodStart) / DAY_MS);

  // Find all completed/active rentals that overlap with the report period
  const rentals = await Rental.findActive({
    equipment_id: equipment._id,
    status: { $in: ['completed', 'active'] },
    delivery_date: { $lt: periodEnd },
    $or: [
      { actual_return_date: { $gt: periodStart } },
      { actual_return_date: null, end_date: { $gt: periodStart } }
    ]
  }).sort({ delivery_date: -1 });

  let totalRentalDays = 0;
  let totalRevenue = 0;
  let lastRental = null;

  for (const rental of rentals) {
    const rentalStart = rental.delivery_date;
    const rentalEnd = rental.actual_return_date || rental.end_date;

    // Calculate overlap with report period
    const overlapStart = new Date(Math.max(rentalStart.getTime(), periodStart.getTime()));
    const overlapEnd = new Date(Math.min(rentalEnd.getTime(), periodEnd.getTime()));
    const overlapDays = Math.max(0, Math.ceil((overlapEnd - overlapStart) / DAY_MS));

    totalRentalDays += overlapDays;

    // Only completed rentals contribute revenue
    if (rental.status === 'completed' && rental.total_cost > 0) {
      totalRevenue += rental.total_cost;
    }

    // Track last rental (most recent by delivery_date)
    if (!lastRental) {
      lastRental = {
        id: rental._id,
        start_date: rental.delivery_date.toISOString(),
        end_date: rental.end_date.toISOString(),
        total_cost: rental.total_cost || 0
      };
    }
  }

  const utilizationRate = totalPeriodDays > 0
    ? Math.round((totalRentalDays / totalPeriodDays) * 10000) / 100
    : 0;

  return res.json({
    equipment_id: equipment._id,
    equipment_name: equipment.name,
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
    total_period_days: totalPeriodDays,
    total_rental_days: totalRentalDays,
    utilization_rate: utilizationRate,
    total_revenue: totalRevenue,
    rental_count: rentals.length,
    last_rental: lastRental
  });
}
```

#### Validation Rules

| # | Condition | Status | Response |
|---|-----------|--------|----------|
| 1 | Equipment not found | 404 | `{"error": "equipment does not exist"}` |
| 2 | Missing dates | 400 | `{"error": "start_date and end_date are required"}` |
| 3 | Invalid format | 400 | `{"error": "invalid date format"}` |
| 4 | end_date <= start_date | 400 | `{"error": "end_date must be after start_date"}` |

#### Response Format

```json
{
  "equipment_id": "ObjectId",
  "equipment_name": "CAT 320 Excavator",
  "period_start": "2024-01-01T00:00:00.000Z",
  "period_end": "2024-06-30T00:00:00.000Z",
  "total_period_days": 181,
  "total_rental_days": 95,
  "utilization_rate": 52.49,
  "total_revenue": 42500.0,
  "rental_count": 4,
  "last_rental": {
    "id": "ObjectId",
    "start_date": "2024-05-15T00:00:00.000Z",
    "end_date": "2024-06-01T00:00:00.000Z",
    "total_cost": 8500.0
  }
}
```

#### Test Cases (12)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_equipment_not_found` | Non-existent equipment | Status 404 |
| 02 | Validation | `test_validation_02_missing_dates` | No start_date/end_date | Status 400 |
| 03 | Validation | `test_validation_03_invalid_date_format` | Malformed date | Status 400 |
| 04 | Validation | `test_validation_04_end_before_start` | end_date <= start_date | Status 400 |
| 05 | Utilization | `test_utilization_05_no_rentals_in_period` | No rentals overlap report period | `utilization_rate == 0`, `rental_count == 0`, `last_rental == null` |
| 06 | Utilization | `test_utilization_06_rental_fully_within_period` | Rental entirely inside report range | `overlap_days == rental_days` |
| 07 | Utilization | `test_utilization_07_rental_starts_before_period` | Rental started before report start | Overlap starts at report start (partial) |
| 08 | Utilization | `test_utilization_08_rental_ends_after_period` | Rental extends past report end | Overlap ends at report end (partial) |
| 09 | Utilization | `test_utilization_09_cancelled_rentals_excluded` | Cancelled rental in period | Not counted in `rental_count` or days |
| 10 | Utilization | `test_utilization_10_revenue_only_from_completed` | Active + completed in period | `total_revenue` only sums completed `total_cost` |
| 11 | Utilization | `test_utilization_11_last_rental_is_most_recent` | Multiple rentals in period | `last_rental` is the one with latest delivery_date |
| 12 | Response | `test_response_12_contains_all_required_fields` | Check response shape | All fields present with correct types |

**Key test example (test 07 — partial overlap):**

```javascript
it('test_utilization_07_rental_starts_before_period', async () => {
  const equip = await createEquipment({ total_quantity: 2 });

  // Rental: Dec 20 - Jan 10 (starts before Q1 report period)
  await createRentalDirectly({
    equipment_id: equip._id,
    delivery_date: new Date('2023-12-20T00:00:00Z'),
    end_date: new Date('2024-01-10T00:00:00Z'),
    actual_return_date: new Date('2024-01-10T00:00:00Z'),
    status: 'completed', total_cost: 2100
  });

  // Report period: Jan 1 - Mar 31 (Q1)
  const res = await request(app)
    .get(`/api/v1/equipment/${equip._id}/utilization`)
    .query({ start_date: '2024-01-01T00:00:00Z', end_date: '2024-03-31T00:00:00Z' })
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).to.equal(200);
  // Overlap: Jan 1 - Jan 10 = 9 days (not full Dec 20 - Jan 10 = 21 days)
  expect(res.body.total_rental_days).to.equal(9);
  expect(res.body.rental_count).to.equal(1);
});
```

#### Independence

Only touches `features/utilization_report/`. Read-only aggregation endpoint — doesn't modify any data. Doesn't interact with booking flow, return processing, caching, payment, or any bug code path.

---

### Feature 6 (Hard): Revenue Analytics with Grouping

**Time:** ~45-60 min | **Area:** Aggregation Pipeline / Multi-Dimension | **Implementation Size:** ~50-60 lines
**Files:** `src/features/revenue_analytics/controller.js` + `src/features/revenue_analytics/routes.js`
**Validates:** Advanced MongoDB aggregation pipeline design, multi-dimensional data grouping, date-range segmentation, and building analytical API responses

#### Description

Implement an analytics endpoint that computes revenue metrics over a date range, grouped by a specified dimension. A fleet manager might ask: "Show me revenue by category for Q1" or "Show me monthly revenue trends for 2024." The endpoint must support three grouping dimensions: `category`, `equipment`, or `month`.

This is a complex aggregation because: (1) Rentals reference equipment by ID — grouping by category requires a lookup/join through Equipment to get category info. (2) Monthly grouping requires splitting rentals that span multiple months (a Jan 20 – Feb 10 rental contributes to both January and February). (3) The aggregation must handle soft deletes, cancelled rentals, and various edge cases.

#### Endpoint

```
GET /api/v1/analytics/revenue?start_date=<ISO8601>&end_date=<ISO8601>&group_by=<category|equipment|month>
Auth: Yes (Bearer token)
```

#### Stub Code (`features/revenue_analytics/controller.js`)

```javascript
async function getRevenueAnalytics(req, res) {
  /* YOUR CODE HERE */
  return res.json({ groups: [], summary: {} });
}
```

#### Solution Code

```javascript
async function getRevenueAnalytics(req, res) {
  const { start_date, end_date, group_by } = req.query;

  if (!start_date || !end_date) {
    return res.status(400).json({ error: 'start_date and end_date are required' });
  }

  const periodStart = new Date(start_date);
  const periodEnd = new Date(end_date);

  if (isNaN(periodStart.getTime()) || isNaN(periodEnd.getTime())) {
    return res.status(400).json({ error: 'invalid date format' });
  }

  if (periodEnd <= periodStart) {
    return res.status(400).json({ error: 'end_date must be after start_date' });
  }

  const validGroupBy = ['category', 'equipment', 'month'];
  if (!group_by || !validGroupBy.includes(group_by)) {
    return res.status(400).json({
      error: 'group_by is required and must be one of: category, equipment, month'
    });
  }

  // Find completed rentals in the period
  const rentals = await Rental.findActive({
    status: 'completed',
    actual_return_date: { $gte: periodStart, $lte: periodEnd }
  });

  // Pre-load equipment and category data for enrichment
  const equipmentIds = [...new Set(rentals.map(r => r.equipment_id.toString()))];
  const equipmentList = await Equipment.find({ _id: { $in: equipmentIds } });
  const equipmentMap = new Map(equipmentList.map(e => [e._id.toString(), e]));

  const categoryIds = [...new Set(equipmentList.map(e => e.category_id.toString()))];
  const categoryList = await Category.find({ _id: { $in: categoryIds } });
  const categoryMap = new Map(categoryList.map(c => [c._id.toString(), c]));

  let groups;

  if (group_by === 'category') {
    const grouped = {};
    for (const rental of rentals) {
      const equip = equipmentMap.get(rental.equipment_id.toString());
      const catId = equip?.category_id?.toString() || 'unknown';
      const cat = categoryMap.get(catId);
      if (!grouped[catId]) {
        grouped[catId] = {
          category_id: catId, category_name: cat?.name || 'Unknown',
          total_revenue: 0, rental_count: 0, avg_rental_value: 0
        };
      }
      grouped[catId].total_revenue += rental.total_cost || 0;
      grouped[catId].rental_count += 1;
    }
    groups = Object.values(grouped).map(g => ({
      ...g,
      total_revenue: Math.round(g.total_revenue * 100) / 100,
      avg_rental_value: g.rental_count > 0
        ? Math.round((g.total_revenue / g.rental_count) * 100) / 100 : 0
    }));
  } else if (group_by === 'equipment') {
    const grouped = {};
    for (const rental of rentals) {
      const eqId = rental.equipment_id.toString();
      const equip = equipmentMap.get(eqId);
      if (!grouped[eqId]) {
        grouped[eqId] = {
          equipment_id: eqId, equipment_name: equip?.name || 'Unknown',
          total_revenue: 0, rental_count: 0, avg_rental_value: 0
        };
      }
      grouped[eqId].total_revenue += rental.total_cost || 0;
      grouped[eqId].rental_count += 1;
    }
    groups = Object.values(grouped).map(g => ({
      ...g,
      total_revenue: Math.round(g.total_revenue * 100) / 100,
      avg_rental_value: g.rental_count > 0
        ? Math.round((g.total_revenue / g.rental_count) * 100) / 100 : 0
    }));
  } else if (group_by === 'month') {
    const grouped = {};
    for (const rental of rentals) {
      const returnDate = rental.actual_return_date;
      const key = `${returnDate.getUTCFullYear()}-${String(returnDate.getUTCMonth() + 1).padStart(2, '0')}`;
      if (!grouped[key]) {
        grouped[key] = {
          month: key, total_revenue: 0, rental_count: 0, avg_rental_value: 0
        };
      }
      grouped[key].total_revenue += rental.total_cost || 0;
      grouped[key].rental_count += 1;
    }
    groups = Object.values(grouped)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map(g => ({
        ...g,
        total_revenue: Math.round(g.total_revenue * 100) / 100,
        avg_rental_value: g.rental_count > 0
          ? Math.round((g.total_revenue / g.rental_count) * 100) / 100 : 0
      }));
  }

  const totalRevenue = rentals.reduce((sum, r) => sum + (r.total_cost || 0), 0);

  return res.json({
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
    group_by,
    groups,
    summary: {
      total_revenue: Math.round(totalRevenue * 100) / 100,
      total_rentals: rentals.length,
      avg_rental_value: rentals.length > 0
        ? Math.round((totalRevenue / rentals.length) * 100) / 100 : 0
    }
  });
}
```

#### Validation Rules

| # | Condition | Status | Response |
|---|-----------|--------|----------|
| 1 | Missing dates | 400 | `{"error": "start_date and end_date are required"}` |
| 2 | Invalid date format | 400 | `{"error": "invalid date format"}` |
| 3 | end_date <= start_date | 400 | `{"error": "end_date must be after start_date"}` |
| 4 | Missing or invalid `group_by` | 400 | `{"error": "group_by is required and must be one of: category, equipment, month"}` |

#### Response Format

```json
{
  "period_start": "2024-01-01T00:00:00.000Z",
  "period_end": "2024-06-30T00:00:00.000Z",
  "group_by": "category",
  "groups": [
    {
      "category_id": "ObjectId",
      "category_name": "Excavators",
      "total_revenue": 42500.0,
      "rental_count": 12,
      "avg_rental_value": 3541.67
    }
  ],
  "summary": {
    "total_revenue": 125000.0,
    "total_rentals": 35,
    "avg_rental_value": 3571.43
  }
}
```

#### Test Cases (11)

| # | Category | Test Name | Description | Key Assertion |
|---|----------|-----------|-------------|---------------|
| 01 | Validation | `test_validation_01_missing_dates` | No start_date/end_date | Status 400 |
| 02 | Validation | `test_validation_02_invalid_date_format` | Malformed date | Status 400 |
| 03 | Validation | `test_validation_03_end_before_start` | end_date <= start_date | Status 400 |
| 04 | Validation | `test_validation_04_missing_group_by` | No `group_by` param | Status 400, "group_by is required" |
| 05 | Validation | `test_validation_05_invalid_group_by` | `group_by=invalid` | Status 400 |
| 06 | Grouping | `test_grouping_06_by_category` | 2 categories with rentals | Each category's `total_revenue` and `rental_count` correct |
| 07 | Grouping | `test_grouping_07_by_equipment` | 3 equipment types with rentals | Each equipment's revenue/count correct |
| 08 | Grouping | `test_grouping_08_by_month` | Rentals across Jan-Mar | 3 month groups, sorted chronologically |
| 09 | Logic | `test_logic_09_cancelled_rentals_excluded` | Cancelled rental in period | Not included in any group or summary |
| 10 | Logic | `test_logic_10_summary_totals_match_groups` | Sum of group totals = summary total | `summary.total_revenue == sum(groups[*].total_revenue)` |
| 11 | Response | `test_response_11_contains_required_fields` | Check response shape | `period_start`, `period_end`, `group_by`, `groups`, `summary` all present |

**Key test example (test 06 — category grouping):**

```javascript
it('test_grouping_06_by_category', async () => {
  const catExcavators = await createCategory({ name: 'Excavators' });
  const catCranes = await createCategory({ name: 'Cranes' });
  const equip1 = await createEquipment({ category_id: catExcavators._id, name: 'CAT 320' });
  const equip2 = await createEquipment({ category_id: catCranes._id, name: 'Liebherr LTM' });

  // Excavator rentals: $1000 + $800 = $1800
  await createCompletedRental({
    equipment_id: equip1._id, total_cost: 1000,
    actual_return_date: new Date('2024-02-15T00:00:00Z')
  });
  await createCompletedRental({
    equipment_id: equip1._id, total_cost: 800,
    actual_return_date: new Date('2024-03-10T00:00:00Z')
  });

  // Crane rental: $2500
  await createCompletedRental({
    equipment_id: equip2._id, total_cost: 2500,
    actual_return_date: new Date('2024-02-28T00:00:00Z')
  });

  const res = await request(app)
    .get('/api/v1/analytics/revenue')
    .query({
      start_date: '2024-01-01T00:00:00Z',
      end_date: '2024-06-30T00:00:00Z',
      group_by: 'category'
    })
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).to.equal(200);
  expect(res.body.groups).to.have.lengthOf(2);

  const excavatorGroup = res.body.groups.find(g => g.category_name === 'Excavators');
  expect(excavatorGroup.total_revenue).to.equal(1800);
  expect(excavatorGroup.rental_count).to.equal(2);

  const craneGroup = res.body.groups.find(g => g.category_name === 'Cranes');
  expect(craneGroup.total_revenue).to.equal(2500);
  expect(craneGroup.rental_count).to.equal(1);

  expect(res.body.summary.total_revenue).to.equal(4300);
  expect(res.body.summary.total_rentals).to.equal(3);
});
```

#### Independence

Only touches `features/revenue_analytics/`. Read-only aggregation endpoint — doesn't modify any data. Doesn't interact with booking flow, return processing, caching, payment processing, or any bug code path.

---

---

## 7. Selection Guide

### Recommended Combinations

**Standard Assessment (3 bugs + 3 features, ~3-4 hours):**
- Bug 1 (Easy: Tiered pricing) + Bug 4 (Medium: Coupon validation) + Bug 8 (Hard: Race condition)
- Feature 1 (Search) + Feature 3 (Cost Estimator) + Feature 5 (Utilization Report)

**Extended Assessment (5 bugs + 3 features, ~4-5 hours):**
- Bug 3 (Easy: NoSQL injection) + Bug 2 (Easy: Availability) + Bug 7 (Medium: IDOR) + Bug 5 (Medium: Cache) + Bug 9 (Hard: Payment idempotency)
- Feature 2 (Category Summary) + Feature 4 (Rental Extension) + Feature 6 (Revenue Analytics)

**Security-Focused Assessment (4 bugs + 2 features):**
- Bug 3 (NoSQL injection) + Bug 7 (IDOR) + Bug 8 (Race condition) + Bug 9 (Payment idempotency)
- Feature 1 (Search) + Feature 3 (Cost Estimator)

**Business Logic Assessment (4 bugs + 3 features):**
- Bug 1 (Tiered pricing) + Bug 4 (Coupon validation) + Bug 6 (Maintenance scheduling) + Bug 10 (Cancellation rollback)
- Feature 3 (Cost Estimator) + Feature 4 (Rental Extension) + Feature 5 (Utilization Report)

**Full-Stack Assessment (5 bugs + 4 features, ~5-6 hours):**
- Bug 2 (Availability) + Bug 5 (Cache) + Bug 6 (Maintenance) + Bug 9 (Payment idempotency) + Bug 10 (Cancellation rollback)
- Feature 1 (Search) + Feature 2 (Category Summary) + Feature 5 (Utilization Report) + Feature 6 (Revenue Analytics)

**Aggregation-Heavy Assessment (3 bugs + 3 features):**
- Bug 2 (Availability computation) + Bug 5 (Equipment cache) + Bug 6 (Maintenance scheduling)
- Feature 2 (Category Summary) + Feature 5 (Utilization Report) + Feature 6 (Revenue Analytics)

### Bug Diversity by Area

| Area | Bugs |
|------|------|
| **Pricing / Algorithm** | Bug 1 (Tiered pricing) |
| **Data Aggregation / Query** | Bug 2 (Availability computation) |
| **Security** | Bug 3 (NoSQL injection), Bug 7 (IDOR/BOLA) |
| **Validation / Concurrency** | Bug 4 (Coupon validation) |
| **Caching / Infrastructure** | Bug 5 (Equipment cache) |
| **Business Logic / Scheduling** | Bug 6 (Maintenance scheduling) |
| **Concurrency / Transactions** | Bug 8 (Race condition) |
| **Distributed Systems / Async** | Bug 9 (Payment idempotency) |
| **State Management / Integrity** | Bug 10 (Cancellation rollback) |

### Feature Diversity by Area

| Area | Features |
|------|----------|
| **Query / Regex** | Feature 1 (Equipment search) |
| **Aggregation / Query** | Feature 2 (Category summary) |
| **Business Logic / Pricing** | Feature 3 (Cost estimator) |
| **Business Logic / Conflict** | Feature 4 (Rental extension) |
| **Aggregation / Date Overlap** | Feature 5 (Utilization report) |
| **Aggregation Pipeline** | Feature 6 (Revenue analytics) |
---

## 8. Independence Matrix

Every bug and feature is fully independent. Each touches a different code path:

| Bug | Primary Files | Code Path | Area |
|-----|--------------|-----------|------|
| 1 (Tiered pricing) | rental.service.js | `calculateBaseCost()` | Pricing algorithm |
| 2 (Availability) | equipment.service.js | `getAvailableUnits()` | Equipment detail query |
| 3 (NoSQL injection) | middleware/sanitize.js | Request sanitization middleware | Security middleware |
| 4 (Coupon validation) | coupon.service.js | `validateAndApplyCoupon()` | Coupon business rules |
| 5 (Cache) | cache.service.js + equipment.controller + rental.service | Cache key design + invalidation | Redis cache layer |
| 6 (Maintenance) | maintenance.service.js | `scheduleMaintenance()` | Maintenance validation |
| 7 (IDOR) | middleware/ownership.js (new) + rental.routes + rental.controller | Ownership middleware chain | Authorization |
| 8 (Race condition) | rental.service.js | `createRental()` transaction wrapper | Booking atomicity |
| 9 (Payment idempotency) | jobs/payment.processor.js + payment.service | Payment processing + idempotency | Async job processing |
| 10 (Cancellation rollback) | rental.service.js | `cancelRental()` side effects | Multi-model state |

| Feature | Primary Files | Code Path | Area |
|---------|--------------|-----------|------|
| 1 (Search) | features/equipment_search/ | Keyword regex query | Query / Regex |
| 2 (Category Summary) | features/category_summary/ | Cross-collection aggregation | Aggregation / Query |
| 3 (Cost Estimator) | features/rental_cost_estimator/ | Tiered pricing calculation | Business Logic / Pricing |
| 4 (Rental Extension) | features/rental_extension/ | Conflict detection + repricing | Business Logic / Conflict |
| 5 (Utilization Report) | features/utilization_report/ | Date overlap aggregation | Aggregation / Date Overlap |
| 6 (Revenue Analytics) | features/revenue_analytics/ | Multi-dimension aggregation pipeline | Aggregation Pipeline |

**Key independence guarantees:**
- Bug 1 (pricing) and Bug 2 (availability) touch different functions in different service files
- Bug 4 (coupon) operates at booking time; Bug 10 (cancellation) operates at cancel time — different lifecycle phases
- Bug 5 (cache key design) and Bug 10 (cache invalidation call) — Bug 5 is about HOW cache stores data; Bug 10 just calls the existing invalidation function
- Bug 7 (IDOR middleware) adds authorization checks; Bug 8 (race condition) wraps creation in a transaction — completely separate concerns
- Bug 8 (race condition) and Bug 10 (cancellation) both touch `rental.service.js` but different functions (`createRental` vs `cancelRental`)
- All features are in `features/` directory and don't interact with any bug code paths
- Feature 3 (cost estimator) and Feature 4 (rental extension) both do pricing, but Feature 3 is read-only preview while Feature 4 mutates an existing rental — different endpoints, different logic
- Feature 5 (utilization) and Feature 6 (revenue) both aggregate rental data, but over different dimensions (equipment-centric vs revenue-centric) with different grouping logic
---
## 9. Branch Strategy & Verification (Codebase-Style)

### Question Structure

Each task (bug or feature) becomes a **separate HackerRank question** with its own codebase copy. This is **codebase-style** — not project-style where all tasks are bundled into one question.

### Branching Model

```
solution/                    (everything works, all tests pass)
  ├── question/bug-1         (only Bug 1 injected, all other code correct)
  ├── question/bug-2         (only Bug 2 injected, all other code correct)
  ├── question/bug-3         (only Bug 3 injected, all other code correct)
  ├── ...
  ├── question/bug-10        (only Bug 10 injected, all other code correct)
  ├── question/feat-1        (only Feature 1 stubbed, all other code correct)
  ├── question/feat-2        (only Feature 2 stubbed, all other code correct)
  ├── question/feat-3        (only Feature 3 stubbed, all other code correct)
  ├── question/feat-4        (only Feature 4 stubbed, all other code correct)
  ├── question/feat-5        (only Feature 5 stubbed, all other code correct)
  └── question/feat-6        (only Feature 6 stubbed, all other code correct)
```

### Solution Branch (`solution`)
- All code works, all features implemented
- All tests pass
- This is the "answer key"

### Question Branches (`question/*`)
- One branch per task
- Each branch has **only ONE defect** (bug injected or feature stubbed)
- Everything else works correctly
- The task's **test group** (6-12 test cases) all fail; all other test groups pass
- App starts without crash
- No signposting (`TODO`, `FIXME`, `BUG`, `HACK`)
- Feature stubs use `/* YOUR CODE HERE */`

### Test File Structure

Each question has its own test file with multiple test cases:

```
tests/
  bug_01_tiered_pricing.test.js         # 8 test cases
  bug_02_availability.test.js           # 8 test cases
  bug_03_nosql_injection.test.js        # 7 test cases
  bug_04_coupon_validation.test.js      # 10 test cases
  bug_05_equipment_cache.test.js        # 8 test cases
  bug_06_maintenance_scheduling.test.js # 9 test cases
  bug_07_idor_ownership.test.js         # 8 test cases
  bug_08_race_condition.test.js         # 10 test cases
  bug_09_payment_idempotency.test.js    # 10 test cases
  bug_10_cancellation_rollback.test.js  # 11 test cases
  feat_01_equipment_search.test.js      # 7 test cases
  feat_02_category_summary.test.js      # 8 test cases
  feat_03_cost_estimator.test.js        # 10 test cases
  feat_04_rental_extension.test.js      # 10 test cases
  feat_05_utilization_report.test.js    # 12 test cases
  feat_06_revenue_analytics.test.js     # 11 test cases
  helpers/
    setup.js                            # DB + Redis setup/teardown
    factory.js                          # Test data factories
```

**Test naming convention:** `test_{category}_{number}_{description}` (e.g., `test_validation_01_equipment_not_found`)

**Total: 147 test cases across 16 questions** (89 for bugs + 58 for features)

### Verification Protocol

For each question branch:
1. Run `npm test` → ONLY that task's test group (6-12 cases) fails, all other groups pass
2. Fix/implement the task → ALL test cases in the group pass
3. Confirm: the fix required writing **substantial code** (not a one-line change)
4. Confirm: the app starts and runs correctly on both pre-fix and post-fix states
5. Confirm: each test case in the group tests a **different aspect** (validation, logic, edge cases, response structure)
