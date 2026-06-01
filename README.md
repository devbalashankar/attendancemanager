# College Attendance Management System

A production-ready, feature-rich Attendance Management System designed for a college class of 48 students. Built with HTML5/CSS3/JS on the frontend, Node.js + Express.js on the backend, and a Supabase PostgreSQL database. Configured for zero-setup serverless deployment on Vercel.

---

## 🛠️ Technology Stack
- **Frontend**: HTML5, CSS3 (Vanilla), JavaScript (ES6)
- **Backend API**: Node.js, Express.js (runs as Vercel Serverless Functions)
- **Database**: Supabase PostgreSQL
- **Security**: JWT (JSON Web Tokens), bcryptjs password hashing
- **Hosting**: Vercel

---

## 📂 Project Structure
```
├── vercel.json                 # Vercel serverless routing configuration
├── package.json                # Project dependencies and scripts
├── README.md                   # Setup and deployment documentation
├── API_DOCUMENTATION.md        # Reference manual for all API routes
├── db/
│   ├── schema.sql              # Database schema tables and indexes
│   └── seed.sql                # Default class details and sample data
├── api/
│   ├── index.js                # Main Express app wrapper for Vercel
│   ├── db.js                   # Postgres database pool connector
│   ├── middleware/
│   │   └── auth.js             # JWT and role checks middleware
│   └── routes/
│       ├── auth.js             # Logins, bypasses, and password resets
│       ├── students.js         # Student CRUD and bulk imports
│       ├── subjects.js         # Subjects order configuration
│       ├── attendance.js       # Mark daily attendance and calculations
│       └── reports.js          # Spreadsheet exports and charts metrics
└── public/
    ├── index.html              # Main Single Page App (SPA) dashboard
    ├── css/
    │   └── styles.css          # Glassmorphic Light/Dark ERP theme stylesheet
    ├── sample-template.csv     # Template for bulk roster imports
    └── js/
        ├── app.js              # State manager and auth router
        ├── student.js          # Student card dashboard and calculators
        ├── cr.js               # CR absentee logs and review panel
        └── admin.js            # Admin stats charts and database panel
```

---

## 🔑 Environment Variables Config
Create a `.env` file in the project root for local development:
```env
PORT=3000
DATABASE_URL=your_supabase_postgresql_connection_string
JWT_SECRET=your_jwt_secret_signing_key_string
DB_INIT_SECRET=initialize
```

---

## 🛠️ Local Development Setup

1. **Install Node.js**: Ensure Node.js (v18+) is installed on your computer.
2. **Clone/Download the project** into your workspace.
3. **Install Dependencies**: Open your terminal in the project directory and run:
   ```bash
   npm install
   ```
4. **Provision Supabase Database**:
   - Go to [Supabase](https://supabase.com) and create a free project.
   - Navigate to **Project Settings > Database** and copy your **Connection String (Transaction/Direct)**.
   - Update `DATABASE_URL` in your `.env` file with this connection string.
5. **Initialize & Seed Database**:
   - Start the local dev server:
     ```bash
     npm run dev
     ```
   - Open your browser and navigate to:
     ```
     http://localhost:3000/api/admin/initialize-db?secret=initialize
     ```
   - This automatically runs `schema.sql` and `seed.sql` to initialize all tables, mapping odd/even electives, assigning CR roles, and loading mock attendance.
6. **Access App**: Open `http://localhost:3000` to log in!

---

## 🎯 Test Credentials Summary

| Role | Username / Roll No | Password | Description |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin1026` | `9247628606` | Full ERP dashboard administrative control |
| **CR 1** | `24021A0236` | `12345678` | Class Representative (Jahnavi Joshi) |
| **CR 2** | `24021A0219` | `12345678` | Class Representative (Tejaswi Rao) |
| **Student** | `24021A0201` to `25021A0260` | `12345678` | Roster of classmates (with gaps & lateral entries) |
| **Student (Readmitted)**| `23021A0245[RA]` | `12345678` | Readmitted student (listed last) |
| **Bypass Override** | *Any roll number* | `244466666` | Master password to log in as any classmate |

---

## 🚀 Detailed Vercel Deployment Guide

Deploying this application to Vercel is extremely fast and takes less than 3 minutes.

### Step 1: Push Code to GitHub
Push this project folder to a repository on your GitHub, GitLab, or Bitbucket account.
```bash
git init
git add .
git commit -m "Initial commit of Attendance System"
# (Link to your remote repository and push)
```

### Step 2: Import Project to Vercel
1. Log in to [Vercel](https://vercel.com).
2. Click the **Add New...** dropdown button and select **Project**.
3. Locate your repository from the imported GitHub account list and click **Import**.

### Step 3: Configure Environment Settings
Before clicking deploy, expand the **Environment Variables** panel in Vercel and add the following keys:

1. **`DATABASE_URL`**: Paste your Supabase PostgreSQL connection string.
2. **`JWT_SECRET`**: Type a secure random text phrase (used to sign user session tokens).
3. **`DB_INIT_SECRET`**: Set to `initialize` (secures the one-click DB initializer endpoint).

### Step 4: Deploy and Initialize
1. Click **Deploy**. Vercel will bundle the serverless functions under `api/` and compile the static assets under `public/` in under a minute.
2. Once the deploy completes, copy your project's Vercel deployment URL (e.g., `https://your-project.vercel.app`).
3. Set up and populate your remote database by accessing the initialization route in your browser:
   ```
   https://your-project.vercel.app/api/admin/initialize-db?secret=initialize
   ```
4. You will see a success JSON response confirming database creation. Your production app is ready! Open the root URL to sign in as the administrator or a class representative.
