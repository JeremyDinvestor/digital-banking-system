# Digital Banking System Backend API

A core banking API built with Node.js, Express, and MongoDB. The system handles customer onboarding with NIBSS identity verification, ledger-based internal transfers, and inter-bank transfers via NIBSS API integration with dynamic status checks and rollback handling.

Built as the final backend assessment for the Phoenix Cohort software development program.

---

## Key Features

- **KYC Onboarding:** Validates identity numbers (BVN / NIN) against external NIBSS services before account creation.
- **Ledger Operations:** Atomic intra-bank fund transfers between internal accounts.
- **Inter-Bank Routing:** Outbound NIBSS transfer routing with error handling and failure rollback mechanisms.
- **Security & Auth:** Stateless JWT authentication, environment-restricted secrets, and sanitized 500 error responses that prevent stack trace leaks.

---

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** MongoDB / Mongoose
- **Integrations:** Axios (NIBSS API Communication)
- **Security & Config:** JSONWebToken, Dotenv

---

## API Reference

### Customer & Auth

- `POST /api/customers/onboard` — Register customer after verifying BVN or NIN against NIBSS.
- `POST /api/customers/login` — Authenticate customer and issue 1-hour JWT.

### Transfers & Accounts

- `POST /api/transfers/internal` — Process ledger transfers between internal bank accounts.
- `POST /api/transfers/external` — Route transfer to external banks via NIBSS.
- `GET /api/accounts/balance` — Fetch authenticated customer balance and ledger history.

---

## Environment Setup

To run locally, create a `.env` file in the project root:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret_key
NIBSS_BASE_URL=[https://api.nibss-sandbox.com](https://api.nibss-sandbox.com)
```
