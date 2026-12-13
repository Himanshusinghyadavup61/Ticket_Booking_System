# StagePass — Event Ticket Booking System

StagePass is a full-stack Event Ticket Booking System built using strict **Test-Driven Development (Red-Green-Refactor)**, a **SOLID layered backend architecture**, a **file-backed SQLite** relational database, and a responsive **React + TypeScript + Tailwind CSS** single-page application.

---

## Key Features & Business Rules

* **JWT Authentication & Role-Based Access Control (RBAC)**
  * Users can register (`POST /api/auth/register`) and log in (`POST /api/auth/login`) with `bcryptjs`-hashed passwords and signed JWT Bearer tokens.
  * Admin-only routes are protected by both JWT authentication (`authenticate`) and role verification (`requireRole('admin')`).
* **Event Catalog & Multi-Criteria Search**
  * Lists upcoming events sorted chronologically (`GET /api/events`), excluding past events.
  * Searches events by `name`, `venue`, `category`, date range (`startDate`, `endDate`), and price range (`minPrice`, `maxPrice`) via `GET /api/events/search`.
  * Enforces unique `eventCode` (case-insensitive) across event creation and updates (`409 Conflict` on collision).
* **Transactional Ticket Booking & Cancellation**
  * Validates whole-number ticket counts (`>= 1` and `<= seatsAvailable`), blocks booking past events, stores `totalPrice = ticketPrice * tickets` at booking time, and atomically decrements `seats_available` inside a SQLite transaction.
  * Allows only the booking owner to cancel a confirmed booking prior to event start, atomically restoring seats and rejecting duplicate cancellations (`409 Conflict`).
* **Responsive Single-Page Application**
  * Sign In / Create Account forms with seeded demo quick-fill buttons.
  * Upcoming Events dashboard with search/filter controls, per-event ticket selector, live total calculation, and disabled `Book` button for sold-out or started events.
  * **My Bookings** view showing booking status and `Cancel` actions restricted to eligible confirmed upcoming bookings.
  * **Admin Console** for creating, editing, deleting events, and adding seats.

---

## Tech Stack & Architecture

### Tech Stack
* **Backend**: Node.js, TypeScript, Express, `better-sqlite3` (file-backed SQLite with `PRAGMA foreign_keys = ON` and WAL mode), Zod, `jsonwebtoken`, `bcryptjs`, Vitest, Supertest, `@vitest/coverage-v8`
* **Frontend**: React 19, TypeScript, React Router, Vite, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, Vitest, React Testing Library (`jsdom`)

### SOLID Layered Backend Architecture

```text
backend/src/
├── config/         # Typed environment configuration loader (env.ts)
├── db/             # SQLite connection factory (connection.ts), DDL (schema.sql), idempotent seed (seed.ts)
├── domain/         # Domain entities & filters (types.ts) and AppError hierarchy (errors.ts)
├── repositories/   # Data-access & ACID transaction layer (userRepository, eventRepository, bookingRepository)
├── services/       # Business rules & invariants (authService, eventService, bookingService)
├── controllers/    # Thin HTTP adapters & Zod payload validation (authController, eventController, bookingController)
├── middleware/     # JWT/RBAC guards (authMiddleware.ts) and JSON error mapping (errorHandler.ts)
├── routes/         # Express route bindings (authRoutes, eventRoutes, bookingRoutes)
└── utils/          # Shared async handler & request validation helpers (http.ts)
```

### Relational Database Schema (`users`, `events`, `bookings`)

* **`users`**: `id` (PK), `name`, `email` (`UNIQUE COLLATE NOCASE`), `password_hash`, `role` (`'user' | 'admin'`), `created_at`
* **`events`**: `id` (PK), `event_code` (`UNIQUE COLLATE NOCASE`), `name`, `venue`, `category`, `date_time`, `ticket_price` (`>= 0`), `seats_available` (`>= 0`), `created_at`, `updated_at`
* **`bookings`**: `id` (PK), `user_id` (FK → `users.id`), `event_id` (FK → `events.id`), `tickets` (`>= 1`), `total_price` (`>= 0`), `booked_at`, `status` (`'confirmed' | 'cancelled'`)

### REST API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user account (`role: 'user'`) and return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user credentials and return JWT |
| `GET` | `/api/events` | Authenticated | List all upcoming events ordered by `dateTime` |
| `GET` | `/api/events/search` | Authenticated | Filter events by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice` |
| `POST` | `/api/events` | Admin | Create a new event (enforces unique `eventCode`) |
| `PUT` | `/api/events/:id` | Admin | Update event details (enforces unique `eventCode`) |
| `DELETE` | `/api/events/:id` | Admin | Delete an event |
| `POST` | `/api/events/:id/add-seats` | Admin | Add seats (`{ "seats": 50 }`) to an event |
| `POST` | `/api/events/:id/book` | Authenticated | Book whole-number tickets (`{ "tickets": 2 }`) for an upcoming event |
| `GET` | `/api/bookings/me` | Authenticated | List the logged-in user's bookings with event metadata |
| `POST` | `/api/bookings/:id/cancel` | Authenticated | Cancel own confirmed booking before event start and restore seats |

---

## Local Setup & Running Locally

### Prerequisites
* **Node.js** `>= 20.0.0` (verified with Node `v24.14.1`)
* **npm** (verified with npm `11.11.0`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment (Optional)
Default local configuration works out of the box. To customize ports, database path, or JWT settings, copy [backend/.env.example](backend/.env.example) to `backend/.env`:

```env
PORT=4000
DATABASE_PATH=./data/ticket_booking.db
JWT_SECRET=change-this-in-production-to-a-long-random-secret
JWT_EXPIRES_IN=24h
CORS_ORIGIN=http://localhost:5173
```

### 3. Seed the Database (Idempotent)
Seeds the demo Admin, demo User, 4 upcoming events (including 1 sold-out event), and 1 past event:

```bash
npm run seed --workspace=backend
```

#### Seeded Demo Credentials
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@stagepass.dev` | `Admin123!` |
| **User** | `user@stagepass.dev` | `User123!` |

### 4. Start Backend & Frontend Dev Servers
Run in two separate terminals from the repository root:

```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — Frontend SPA (http://localhost:5173)
npm run dev:frontend
```

The Vite dev server proxies `/api/*` requests directly to `http://localhost:4000`.

### 5. Production Build

```bash
npm run build
```

---

## Testing & Test Report

Run all backend and frontend tests:

```bash
# Run both backend and frontend test suites
npm run test

# Run backend unit & integration tests with V8 coverage
npm run test:coverage --workspace=backend

# Run frontend React Testing Library component tests
npm run test --workspace=frontend
```

* **Latest Results**:
  * Backend: **8 test files passed (41 tests passed)** with **92.2%** statement coverage, **89.73%** branch coverage, **96.34%** function coverage, and **92.2%** line coverage.
  * Frontend: **4 test files passed (6 tests passed)**.
* Full test breakdown and V8 coverage table: [TEST_REPORT.md](TEST_REPORT.md)

---

## Screenshots

### Sign In & Registration
![Sign In Page](docs/screenshots/auth-login.png)

### Upcoming Events Dashboard & Search
![Upcoming Events Dashboard](docs/screenshots/events-dashboard.png)

### My Bookings & Cancellation
![My Bookings Page](docs/screenshots/my-bookings.png)

### Admin Console
![Admin Console](docs/screenshots/admin-console.png)

---

## My AI Usage

### AI Tools Used
* **Antigravity AI Coding Assistant (powered by Gemini)**: Used within the IDE as a pair-programming and verification assistant across planning, TDD backend development, frontend implementation, and browser testing.

### How AI Was Used
* **Architecture & Schema Design**: Reviewed the TDD Kata PDF requirements with Antigravity to propose the TypeScript/Express/SQLite/React stack, relational schema constraints (`users`, `events`, `bookings`), and SOLID layered module boundaries.
* **Strict Red-Green-Refactor TDD**: Directed the assistant in explicit Red → Green → Refactor phases for Authentication, Events, and Bookings—writing failing Vitest/Supertest unit and integration tests first, verifying failures, implementing minimal repository/service/controller/route code to pass, and refactoring shared helpers (`asyncHandler`, `parseWithSchema`, `parsePositiveId`, query builders, and SQLite transaction guards).
* **Frontend & Component Tests**: Generated the React + Tailwind CSS pages (`AuthPage`, `EventsPage`, `BookingsPage`, `AdminPage`), API client, and React Testing Library component tests, and caught UI edge cases (such as controlled numeric input clearing during typing and ARIA tab roles on auth mode switchers).
* **Browser Verification & Documentation**: Used the browser subagent to execute end-to-end user and admin flows against the live local servers, capture screenshots, and assemble `TEST_REPORT.md` and `README.md`.

### Reflection on Workflow Impact
* Using AI accelerated project scaffolding, repetitive test case authoring, and multi-layer wiring while preserving strict engineering discipline through Red-Green-Refactor checkpoints.
* Keeping human review gates between Red, Green, and Refactor commits ensured every generated test assertion, SQL constraint, transactional boundary, and UI behavior was independently verified rather than accepted blindly.
