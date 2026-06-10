# TalentForge Backend API

Node.js + Express + MySQL REST API for the TalentForge HR & Recruitment Platform.

## Requirements

- Node.js 20+
- MySQL 8.0+
- npm 9+

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your database credentials and JWT secret

# 3. Set up the database
# Import the schema from talentforge-database repo:
mysql -u root -p < ../talentforge-database/schema.sql
mysql -u root -p talentforge < ../talentforge-database/seed.sql

# 4. Start development server
npm run dev

# 5. Start production server
npm start
```

## API Base URL

```
http://localhost:5000/api
```

## Authentication

All protected routes require a Bearer token in the Authorization header:

```
Authorization: Bearer <jwt_token>
```

Roles: `admin`, `hr`, `manager`, `employee`

## Endpoints

### Auth
| Method | Route | Description |
|--------|-------|-------------|
| POST | /auth/register | Register new user |
| POST | /auth/login | Login |
| GET | /auth/me | Get current user |
| PUT | /auth/change-password | Change password |

### Employees
| Method | Route | Access |
|--------|-------|--------|
| GET | /employees | All |
| GET | /employees/:id | All |
| POST | /employees | admin, hr |
| PUT | /employees/:id | admin, hr |
| DELETE | /employees/:id | admin |

### Jobs
| Method | Route | Access |
|--------|-------|--------|
| GET | /jobs | Public |
| GET | /jobs/:id | Public |
| POST | /jobs | admin, hr |
| PUT | /jobs/:id | admin, hr |
| DELETE | /jobs/:id | admin, hr |

### Applications
| Method | Route | Access |
|--------|-------|--------|
| GET | /applications | admin, hr, manager |
| POST | /applications | Public |
| PUT | /applications/:id | admin, hr, manager |

### Leave Requests
| Method | Route | Access |
|--------|-------|--------|
| GET | /leave-requests | Scoped by role |
| POST | /leave-requests | Authenticated |
| PUT | /leave-requests/:id | Authenticated |

### Documents
| Method | Route | Access |
|--------|-------|--------|
| POST | /documents/upload | Authenticated |
| GET | /documents | Authenticated |
| GET | /documents/:id/url | Authenticated |
| DELETE | /documents/:id | admin, hr |

### Reports
| Method | Route | Access |
|--------|-------|--------|
| GET | /reports/dashboard | admin, hr, manager |

### Admin
| Method | Route | Access |
|--------|-------|--------|
| GET | /admin/users | admin |
| PUT | /admin/users/:id | admin |
| DELETE | /admin/users/:id | admin |
| GET | /admin/departments | Authenticated |
| POST | /admin/departments | admin, hr |

## Docker

```bash
docker build -t talentforge-backend .
docker run -p 5000:5000 --env-file .env talentforge-backend
```

## Environment Variables

See `.env.example` for all required variables.
