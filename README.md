# CivicLens – Smart City Complaint Management System

CivicLens is a full-stack civic-tech platform enabling citizens to report local municipal issues with GPS coordinates and photos, while empowering administrators and field workers to triage, assign, track, and resolve complaints in real time.

## Key Features

- **Role-Based Portals**: Citizen, Field Worker, and Administrator portals protected by JWT + role-based access control.
- **8 Municipal Categories & Dynamic Departments**: Road Damage / Potholes, Garbage / Waste Management, Water Leakage, Streetlight Problems, Drainage / Sewage, Electricity Problems, Public Property Damage, and Other.
- **Complete Status Workflow & Timeline**: `Submitted` → `Under Review` → `Assigned` → `In Progress` → `Resolved` → `Closed`, plus `Rejected` and `Reopened`, with full actor/timestamp/remarks history.
- **Duplicate Complaint Detection**: Checks category, 500m geographic proximity (`2dsphere`), recency, and text similarity, allowing citizens to view or support existing complaints instead of duplicating.
- **Automatic SLA Escalation (`node-cron`)**: Priority-based deadlines (`Low`: 7d, `Medium`: 5d, `High`: 3d, `Critical`: 24h) automatically escalate overdue tickets, notify admins/workers, and highlight them on the Admin Dashboard.
- **Real-Time Socket.IO Notifications**: Live bell badge updates and toast alerts without page refresh.
- **Interactive Maps & Heatmap**: OpenStreetMap + Leaflet location picker on complaint submission and filterable city complaint heatmap on Landing & Analytics pages.
- **Before / Progress / After Resolution Photos & Citizen Feedback**: Workers upload field proof; complaint owners submit 1–5 star ratings and optional photos after resolution.
- **CSV Report Export**: Filterable report export from the Admin console.

## Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JS (ES6+), Bootstrap 5, Font Awesome, Leaflet.js + `leaflet.heat`, Chart.js, Socket.IO Client.
- **Backend**: Node.js, Express.js, MongoDB, Mongoose, JWT, `bcrypt`, `socket.io`, `multer`, Cloudinary (with automatic local `/uploads` fallback), `node-cron`, `helmet`, `cors`, `express-rate-limit`, `express-validator`.

## Project Structure

```text
CivicLens/
├── frontend/
│   ├── index.html, login.html, register.html, track-complaint.html, 404.html
│   ├── citizen-dashboard.html, submit-complaint.html, complaint-details.html, profile.html
│   ├── worker-dashboard.html
│   ├── admin-dashboard.html, manage-complaints.html, manage-users.html, analytics.html
│   ├── css/styles.css
│   ├── js/ (api.js, auth.js, ui.js, notifications.js, pages/*.js)
│   ├── assets/logo.svg
│   └── components/ (navbar.html, footer.html)
├── backend/
│   ├── config/ (db.js, cloudinary.js, constants.js)
│   ├── controllers/ (authController.js, categoryController.js, complaintController.js, adminController.js, workerController.js, notificationController.js)
│   ├── middleware/ (authMiddleware.js, errorMiddleware.js, uploadMiddleware.js, validateMiddleware.js)
│   ├── models/ (User.js, Complaint.js, Notification.js, Category.js, Counter.js)
│   ├── routes/ (authRoutes.js, categoryRoutes.js, complaintRoutes.js, adminRoutes.js, workerRoutes.js, notificationRoutes.js)
│   ├── services/ (duplicateService.js, escalationService.js, notificationService.js)
│   ├── sockets/socketHandler.js
│   ├── jobs/escalationJob.js
│   ├── utils/ (apiError.js, complaintHelpers.js, jwt.js, seed.js)
│   ├── uploads/
│   ├── app.js
│   └── server.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Local Setup Instructions

### 1. Prerequisites
- **Node.js** v18+ (tested on Node v22)
- **MongoDB** v6+ running locally (`mongod`) or a MongoDB Atlas URI

### 2. Install Dependencies & Configure Environment
```bash
npm install
cp .env.example .env
```
Edit `.env` and set at minimum:
- `MONGO_URI=mongodb://127.0.0.1:27017/civiclens`
- `JWT_SECRET=<your-long-random-secret>`
- Optional: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (if omitted, images are saved locally to `backend/uploads/` and served at `/uploads/...`).

### 3. Seed Sample Data & Create Admin Account
```bash
npm run seed
```
This creates default categories, sample complaints, notifications, and accounts:
- **Admin**: `admin@civiclens.gov` / `Admin@123456` (configurable via `SEED_ADMIN_*` in `.env`)
- **Workers**: `worker.roads@civiclens.gov` / `Worker@123456` (and `worker.sanitation@civiclens.gov`, `worker.utilities@civiclens.gov`, `worker.electrical@civiclens.gov`)
- **Citizens**: `aarav@example.com` / `Citizen@123456`, `sophia@example.com`, `liam@example.com`

### 4. Run the Application
```bash
npm run dev
```
Open `http://localhost:5000` in your browser.

## REST API Reference

### Authentication
- `POST /api/auth/register` – Register a citizen account
- `POST /api/auth/login` – Authenticate and receive JWT
- `GET /api/auth/me` – Current authenticated user
- `POST /api/auth/logout` – Logout
- `PATCH /api/auth/profile` – Update profile & avatar
- `PATCH /api/auth/password` – Change password

### Complaints
- `GET /api/complaints/public/stats` – Public landing statistics
- `GET /api/complaints/public/recent` – Recently resolved complaints & testimonials
- `GET /api/complaints/heatmap` – Filtered spatial coordinates for heatmap
- `GET /api/complaints/track/:complaintId` – Public lookup by `CIV-YYYY-XXXXXX`
- `POST /api/complaints/check-duplicate` – Check nearby duplicate complaints
- `POST /api/complaints` – Submit complaint (multipart/form-data with up to 5 images)
- `GET /api/complaints` – Role-scoped complaint list with pagination, filtering & search
- `GET /api/complaints/:id` – Complaint details & timeline
- `PATCH /api/complaints/:id/status` – Update status/priority (Admin / Owner close)
- `PATCH /api/complaints/:id/assign` – Assign field worker (Admin)
- `PATCH /api/complaints/:id/priority` – Update priority & SLA deadline (Admin)
- `POST /api/complaints/:id/remarks` – Add internal remark (Admin/Worker)
- `POST /api/complaints/:id/support` – Support existing complaint
- `POST /api/complaints/:id/feedback` – Submit 1–5 rating & feedback (Owner only)
- `POST /api/complaints/:id/reopen` – Reopen resolved/closed complaint

### Admin
- `GET /api/admin/dashboard` – Dashboard KPIs, overdue list, recent complaints
- `GET /api/admin/analytics` – Aggregations by category, status, priority, month, department, worker
- `GET /api/admin/users` & `POST /api/admin/users` & `PATCH /api/admin/users/:id` – User management
- `GET /api/admin/reports` – JSON or CSV (`?format=csv`) export
- `GET /api/categories`, `POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id`

### Worker
- `GET /api/worker/tasks` – Worker's assigned tasks & counts
- `PATCH /api/worker/tasks/:id/accept` – Accept task
- `PATCH /api/worker/tasks/:id/reject` – Decline task with reason
- `PATCH /api/worker/tasks/:id/start` – Start work (optional before images)
- `PATCH /api/worker/tasks/:id/progress` – Upload progress photos & remarks
- `PATCH /api/worker/tasks/:id/resolve` – Mark resolved (optional after images)

### Notifications
- `GET /api/notifications` – Fetch user notifications & unread count
- `PATCH /api/notifications/:id/read` – Mark one read
- `PATCH /api/notifications/read-all` – Mark all read

## Deployment Instructions

1. Provision a MongoDB Atlas cluster and set `MONGO_URI`.
2. Set `NODE_ENV=production`, a strong `JWT_SECRET`, `CLIENT_URL=https://your-domain.com`, and Cloudinary credentials for persistent image storage across stateless containers.
3. Start with `npm start` (or a process manager like PM2: `pm2 start backend/server.js --name civiclens`).
4. Ensure WebSocket upgrades are enabled on your reverse proxy (Nginx / Render / Railway) for `/socket.io/`.
