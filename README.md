# CorporateMart — HR, Attendance & Payroll Management System (MERN Stack)

A complete **MERN Stack** (MongoDB + Express + React/Vite + Node.js) **HR, Attendance & Payroll Management System** using pure JavaScript, Tailwind CSS, React Hook Form + Zod, TanStack Query, Multer/S3 storage, `pdfkit` PDF salary slips, and Nodemailer.

---

## Architecture

- **`server/`** — Node.js + Express REST API (`http://localhost:5000` locally, exported via `api/index.js` for Vercel Serverless Functions), Mongoose ODM with global connection caching, JWT auth (`httpOnly` cookies), Multer/S3 file uploads, `pdfkit` payslip generator, Nodemailer (`dev` & `smtp` drivers), and Vitest unit tests.
- **`client/`** — React 19 + Vite + Tailwind CSS v4 + React Router + TanStack Query + Recharts (`http://localhost:5173`, proxying `/api` to Express).
- **`api/index.js` + `vercel.json`** — Single-project Vercel deployment configuration routing `/api/*` to Express and all frontend paths (including `/join`) to React Router (`client/dist/index.html`).

---

## Demo Credentials (after `npm run seed`)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@demo.com` | `Admin@123` |
| **HR** | `hr@demo.com` | `Hr@123456` |
| **Accounts** | `accounts@demo.com` | `Accounts@123` |

Public Candidate-Only Onboarding Link: `<your-domain>/join` (e.g. `http://localhost:5173/join` locally, or `https://your-app.vercel.app/join` in production — generated automatically from `window.location.origin`).

---

## Local Setup & Run

1. **Install dependencies (root, server, client):**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
2. **Configure `server/.env`** (copy from `server/.env.example` and set `MONGODB_URI`, `JWT_SECRET`, `ENCRYPTION_KEY`).
3. **Seed demo data (1 clean employee record + staff logins):**
   ```bash
   npm run seed:reset
   ```
4. **Run both Express API & React Vite client:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`.
5. **Run unit tests & build check:**
   ```bash
   npm test
   npm run build
   ```

---

## Deploy Whole App on Vercel (Single Project)

This repository includes `vercel.json` and `api/index.js` at the root so both the React frontend and Express `/api/*` backend deploy together on one Vercel domain (ensuring `/join`, QR codes, and `httpOnly` JWT cookies work automatically on your live domain):

1. Push the repository to GitHub/GitLab/Bitbucket and import it into **Vercel** (keep **Root Directory** as `./`, leave Framework Preset as **Other** so `vercel.json` controls install/build/output).
2. Add **Environment Variables** in Vercel Project Settings:
   - `MONGODB_URI` — MongoDB Atlas connection string (whitelist `0.0.0.0/0` in Atlas Network Access for Vercel serverless IPs)
   - `JWT_SECRET` — 64-character random hex secret
   - `JWT_REFRESH_SECRET` — 64-character random hex secret
   - `ENCRYPTION_KEY` — 64-character hex key (32 bytes for AES-256-GCM; keep backed up!)
   - `CLIENT_URL` — `https://your-domain.vercel.app`
   - `STORAGE_DRIVER` — `s3` (recommended for persistent uploads & PDFs on Vercel) with `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (Cloudflare R2 or AWS S3)
   - `MAIL_DRIVER` — `smtp` with `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` (e.g. Resend SMTP or company SMTP)
   *(Note: if `STORAGE_DRIVER=local` or `MAIL_DRIVER=dev` is left on Vercel during an initial preview test, they safely use `/tmp`, which is ephemeral across serverless restarts.)*
3. Deploy! Once live, open `https://your-domain.vercel.app`:
   - Your **Candidate Join Link** & **QR Code** automatically update to `https://your-domain.vercel.app/join`.
   - Seed the production Atlas database once from your terminal using `npm run seed` against your production `MONGODB_URI`, then change demo passwords in Settings.
