# EquipRent - Helper curl Scripts

## Available Scripts

| # | Script | Auth | Description |
|---|--------|------|-------------|
| 01 | `01_health_check.sh` | No | Check if server is running |
| 02 | `02_register_user.sh` | No | Register a new user (auto-generates email) |
| 03 | `03_login.sh` | No | Login and get JWT token |
| 04 | `04_get_current_user.sh` | Yes | Get current user profile |
| 05 | `05_create_category.sh` | Yes | Create equipment category |
| 06 | `06_list_categories.sh` | No | List all categories |
| 07 | `07_create_equipment.sh` | Yes | Add equipment to inventory |
| 08 | `08_list_equipment.sh` | No | List equipment (with optional category filter) |
| 09 | `09_check_availability.sh` | Yes | Check equipment availability for date range |
| 10 | `10_create_rental.sh` | Yes | Book equipment (with optional coupon) |
| 11 | `11_list_rentals.sh` | Yes | List current user's rentals |
| 12 | `12_get_rental.sh` | Yes | Get rental details |
| 13 | `13_return_rental.sh` | Yes | Return rented equipment |
| 14 | `14_cancel_rental.sh` | Yes | Cancel a pending rental |
| 15 | `15_create_coupon.sh` | Yes | Create a discount coupon |
| 16 | `16_validate_coupon.sh` | Yes | Validate a coupon code |
| 17 | `17_schedule_maintenance.sh` | Yes | Schedule equipment maintenance |
| 18 | `18_list_maintenance.sh` | Yes | List maintenance records |
| 19 | `19_complete_maintenance.sh` | Yes | Mark maintenance complete |
| 20 | `20_get_payments.sh` | Yes | List payments for a rental |

## How It Works

1. **arguments.json** stores all state (credentials, tokens, IDs)
2. Scripts **automatically read** from this file
3. Scripts **automatically write** successful results back
4. You can **manually edit** `arguments.json` to customize parameters

## Quick Start (Happy Path)

```bash
./01_health_check.sh          # Verify server
./02_register_user.sh          # Register + auto-saves token
./05_create_category.sh        # Create "Excavators" category
./07_create_equipment.sh       # Add equipment to category
./09_check_availability.sh     # Check availability
./10_create_rental.sh          # Book equipment
./11_list_rentals.sh           # See your bookings
./14_cancel_rental.sh          # Cancel the rental
```

## With Coupons

```bash
./15_create_coupon.sh          # Creates SUMMER20 coupon
COUPON_CODE=SUMMER20 ./10_create_rental.sh  # Book with discount
```

## Maintenance Flow

```bash
./17_schedule_maintenance.sh   # Schedule maintenance
./18_list_maintenance.sh       # See records
./19_complete_maintenance.sh   # Mark complete
```

## Customization

Override any parameter via environment variables:

```bash
# Custom equipment
EQUIP_NAME="Komatsu PC200" DAILY_RATE=150 WEEKLY_RATE=800 ./07_create_equipment.sh

# Custom coupon
CODE=WINTER50 DISCOUNT_TYPE=fixed DISCOUNT_VALUE=50 ./15_create_coupon.sh

# Custom rental dates
START_DATE=2026-03-01T00:00:00Z END_DATE=2026-03-15T00:00:00Z ./10_create_rental.sh

# Different server
BASE_URL=http://localhost:3000 ./01_health_check.sh
```

## Notes

- Requires `jq` for JSON parsing (falls back to `python3 -m json.tool`)
- All scripts source `common.sh` for shared functions
- Reset state by copying `arguments.template.json` to `arguments.json`
