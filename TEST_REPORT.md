# Test Report — StagePass Event Ticket Booking System

Generated: 2026-12-13

## Summary

| Workspace | Command | Test Files | Tests Passed | Status |
| :--- | :--- | :---: | :---: | :---: |
| Backend (`@ticket-booking/backend`) | `npm run test:coverage --workspace=backend` | 8 / 8 | 41 / 41 | Passed |
| Frontend (`@ticket-booking/frontend`) | `npm run test --workspace=frontend` | 4 / 4 | 6 / 6 | Passed |
| **Total** | — | **12 / 12** | **47 / 47** | **Passed** |

---

## Backend Test Suite (`vitest run --coverage`)

* **Duration**: 5.74s
* **Test Files (8 passed, 41 tests passed)**:
  * `tests/schema.test.ts` (1 test)
  * `tests/seed.test.ts` (1 test)
  * `tests/auth.service.test.ts` (5 tests)
  * `tests/auth.routes.test.ts` (8 tests)
  * `tests/events.service.test.ts` (7 tests)
  * `tests/events.routes.test.ts` (9 tests)
  * `tests/bookings.service.test.ts` (6 tests)
  * `tests/bookings.routes.test.ts` (4 tests)

### Backend V8 Code Coverage

```text
 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |    92.2 |    89.73 |   96.34 |    92.2 |                   
 src               |   97.72 |       50 |     100 |   97.72 |                   
  app.ts           |   97.72 |       50 |     100 |   97.72 | 55                
 src/config        |      20 |      100 |       0 |      20 |                   
  env.ts           |      20 |      100 |       0 |      20 | 15-22             
 src/controllers   |     100 |      100 |     100 |     100 |                   
  authController.ts|     100 |      100 |     100 |     100 |                   
  bookingController.ts|    100 |      100 |     100 |     100 |                   
  eventController.ts|    100 |      100 |     100 |     100 |                   
 src/db            |   88.19 |       90 |   83.33 |   88.19 |                   
  connection.ts    |     100 |      100 |     100 |     100 |                   
  seed.ts          |   86.17 |     87.5 |      75 |   86.17 | 121-132,139-143   
 src/domain        |     100 |      100 |     100 |     100 |                   
  errors.ts        |     100 |      100 |     100 |     100 |                   
  types.ts         |       0 |        0 |       0 |       0 |                   
 src/middleware    |   61.97 |     87.5 |      75 |   61.97 |                   
  authMiddleware.ts|      90 |    91.66 |     100 |      90 | 41-43             
  errorHandler.ts  |   41.46 |       75 |      50 |   41.46 | 4-11,35-52        
 src/repositories  |   94.85 |    86.66 |     100 |   94.85 |                   
  bookingRepository.ts|  93.49 |    84.84 |     100 |   93.49 | 213-214,227-228   
  eventRepository.ts|  95.91 |    90.62 |     100 |   95.91 | 205-206,216-217   
  userRepository.ts|   95.12 |       80 |     100 |   95.12 | 77-78             
 src/routes        |     100 |      100 |     100 |     100 |                   
  authRoutes.ts    |     100 |      100 |     100 |     100 |                   
  bookingRoutes.ts |     100 |      100 |     100 |     100 |                   
  eventRoutes.ts   |     100 |      100 |     100 |     100 |                   
 src/services      |   95.94 |    89.33 |     100 |   95.94 |                   
  authService.ts   |   95.55 |    91.66 |     100 |   95.55 | 105-106,116-117   
  bookingService.ts|     100 |      100 |     100 |     100 |                   
  eventService.ts  |   95.32 |    86.04 |     100 |   95.32 | 15,20-21,105-106  
 src/utils         |   92.85 |    85.71 |     100 |   92.85 |                   
  http.ts          |   92.85 |    85.71 |     100 |   92.85 | 39-40             
-------------------|---------|----------|---------|---------|-------------------
```

---

## Frontend Test Suite (`vitest run`)

* **Duration**: 11.83s
* **Test Files (4 passed, 6 tests passed)**:
  * `src/pages/AuthPage.test.tsx` (2 tests): Login validation/error display, registration mode switch & submit.
  * `src/pages/EventsPage.test.tsx` (2 tests): Live total calculation, disabled `Book` button when sold out or started, booking submission, multi-criteria search filtering.
  * `src/pages/BookingsPage.test.tsx` (1 test): `Cancel` button visibility restricted to confirmed upcoming bookings, cancellation submission.
  * `src/pages/AdminPage.test.tsx` (1 test): Event creation, adding seats, updating event, deleting event.
