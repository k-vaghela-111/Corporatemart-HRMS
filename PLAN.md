# HR, Attendance & Payroll Management System — Architecture & Plan

## 1. Folder Structure

```text
project-hr/
├── docker-compose.yml              # Local MongoDB single-node replica set (rs0)
├── next.config.ts                  # Security headers, images config
├── package.json
├── .env.example
├── .env.local
├── README.md
├── src/
│   ├── middleware.ts               # Edge/Node route protection & role guards
│   ├── app/
│   │   ├── layout.tsx              # Root layout (ThemeProvider, QueryProvider, Toaster)
│   │   ├── page.tsx                # Redirects to role dashboard or /login
│   │   ├── login/page.tsx          # Staff & Employee login + forgot password
│   │   ├── reset-password/page.tsx # Password reset page
│   │   ├── join/page.tsx           # Public permanent onboarding link (/join)
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx          # Role-based sidebar, topbar, notifications, theme toggle
│   │   │   ├── dashboard/page.tsx  # Admin/HR/Accounts/Employee role-aware dashboard
│   │   │   ├── onboarding/
│   │   │   │   ├── page.tsx        # HR/Admin onboarding queue & link settings
│   │   │   │   └── [id]/page.tsx   # Submission detail, inline doc preview, approve/reject
│   │   │   ├── employees/
│   │   │   │   ├── page.tsx        # Employee directory (search, filter, export)
│   │   │   │   └── [id]/page.tsx   # Full employee profile, docs, attendance, slips, exit
│   │   │   ├── attendance/page.tsx # Daily sheet, monthly grid, leaves, holidays, CSV
│   │   │   ├── payroll/page.tsx    # HR monthly payroll calculation & send to accounts
│   │   │   ├── accounts/page.tsx   # Accounts received runs, verify, mark paid, bank CSV, slips
│   │   │   ├── reports/page.tsx    # Attendance, payroll register, dept cost, PF/ESI/PT, joiners
│   │   │   ├── audit-logs/page.tsx # Searchable & exportable audit log
│   │   │   ├── settings/page.tsx   # Company settings, salary rules, onboarding link, users
│   │   │   └── portal/page.tsx     # Employee self-service portal (profile, attendance, slips)
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── auth/
│   │       │   ├── login/route.ts
│   │       │   ├── logout/route.ts
│   │       │   ├── me/route.ts
│   │       │   ├── change-password/route.ts
│   │       │   ├── forgot-password/route.ts
│   │       │   └── reset-password/route.ts
│   │       ├── users/route.ts                  # Admin CRUD for HR/Accounts/Employee users
│   │       ├── users/[id]/route.ts
│   │       ├── files/
│   │       │   ├── presign/route.ts            # Presigned upload URL (local & s3)
│   │       │   ├── local-upload/route.ts       # Local driver PUT/POST target
│   │       │   └── [key]/route.ts              # Authenticated signed download/preview
│   │       ├── onboarding/
│   │       │   ├── status/route.ts             # Public: check link ON/OFF & passcode requirement
│   │       │   ├── verify-passcode/route.ts    # Public: verify optional joining passcode
│   │       │   ├── submit/route.ts             # Public: rate-limited submit (honeypot, dup check)
│   │       │   ├── lookup/route.ts             # Public: lookup by refNo + phone for corrections
│   │       │   ├── route.ts                    # HR/Admin: list submissions
│   │       │   ├── [id]/route.ts               # HR/Admin: view submission
│   │       │   ├── [id]/review/route.ts        # HR/Admin: approve (create employee), reject, correction, spam
│   │       │   └── [id]/reveal/route.ts        # Reveal sensitive fields (audit logged)
│   │       ├── employees/
│   │       │   ├── route.ts                    # List/search employees
│   │       │   ├── [id]/route.ts               # Get/update/soft-delete employee
│   │       │   ├── [id]/reveal/route.ts        # Reveal Aadhaar/PAN/Bank (audit logged)
│   │       │   └── [id]/exit/route.ts          # Employee exit & F&F settlement
│   │       ├── attendance/
│   │       │   ├── route.ts                    # Daily/monthly fetch & mark attendance
│   │       │   ├── bulk/route.ts               # Mark all present, copy yesterday, bulk edit
│   │       │   ├── lock/route.ts               # Lock/unlock month (Admin unlock)
│   │       │   ├── import/route.ts             # CSV import
│   │       │   └── export/route.ts             # CSV export
│   │       ├── leaves/
│   │       │   ├── route.ts                    # List/apply leaves
│   │       │   └── [id]/route.ts               # Approve/reject leave
│   │       ├── holidays/
│   │       │   ├── route.ts                    # List/create holidays
│   │       │   └── [id]/route.ts               # Delete holiday
│   │       ├── payroll/
│   │       │   ├── route.ts                    # List payroll runs
│   │       │   ├── calculate/route.ts          # HR: calculate/recalculate month payroll
│   │       │   ├── [runId]/route.ts            # Get run + items
│   │       │   ├── [runId]/items/[itemId]/route.ts # HR/Accounts adjust bonus/deduction with remark
│   │       │   ├── [runId]/send-to-accounts/route.ts
│   │       │   └── [runId]/return-to-hr/route.ts
│   │       ├── accounts/
│   │       │   ├── [runId]/verify/route.ts     # Verify item(s)
│   │       │   ├── [runId]/mark-paid/route.ts  # Single or bulk mark paid + auto-generate PDF slip
│   │       │   └── [runId]/bank-csv/route.ts   # Export bank-transfer CSV
│   │       ├── slips/
│   │       │   ├── [itemId]/download/route.ts  # Download PDF slip
│   │       │   ├── [itemId]/regenerate/route.ts
│   │       │   ├── [itemId]/send/route.ts      # Email single slip
│   │       │   └── send-batch/route.ts         # Batched "Send All Salary Slips" + progress/retry
│   │       ├── dashboard/route.ts              # Role-specific KPIs & charts
│   │       ├── reports/route.ts                # Attendance, payroll, dept cost, PF/ESI/PT, joiners
│   │       ├── notifications/route.ts          # Get/mark-read notifications
│   │       ├── audit-logs/route.ts             # Searchable audit logs
│   │       ├── settings/route.ts               # Company, salary rules, onboarding link settings
│   │       └── dev-emails/route.ts             # Dev-only: list/preview saved dev emails
│   ├── lib/
│   │   ├── db.ts                   # Cached Mongoose connection on globalThis
│   │   ├── auth.ts                 # jose JWT sign/verify, cookie helpers, RBAC guard
│   │   ├── crypto.ts               # AES-256-GCM encrypt/decrypt, SHA-256 hash, masking
│   │   ├── storage.ts              # storageService (local + s3 drivers, presign, signed read)
│   │   ├── mail.ts                 # mailService (dev file + smtp drivers)
│   │   ├── pdf.ts                  # pdfkit professional salary slip generator
│   │   ├── payroll-calc.ts         # Pure payroll calculation engine (paise integer math)
│   │   ├── rate-limit.ts           # MongoDB-backed IP rate limiter
│   │   ├── audit.ts                # Audit log helper
│   │   ├── notify.ts               # In-app + email notification helper
│   │   └── validators.ts           # Shared Zod schemas
│   ├── models/                     # Mongoose models with indexes
│   └── components/                 # Reusable UI components (shadcn-style + domain components)
└── tests/
    ├── payroll-calc.test.ts        # Unit tests (28/30/31 days, mid-month join, half-day, unpaid leave)
    └── rbac.test.ts                # Role-access & state-transition tests
```

## 2. Database Schema (MongoDB + Mongoose)

1. **users**: `email` (unique), `passwordHash`, `name`, `role` (`ADMIN`|`HR`|`ACCOUNTS`|`EMPLOYEE`), `employeeId` (ref), `isActive`, `failedLoginAttempts`, `lockUntil`, `resetTokenHash`, `resetTokenExpiry`, `lastLoginAt`, `deletedAt`
2. **settings** (singleton key `default`): `companyName`, `companyAddress`, `companyLogoKey`, `weeklyOffDays` (`[0]` for Sunday, optional alt Saturday), `workingDaysMode` (`calendar_days`|`working_days`), `latePenaltyPerMarkPaise`, `overtimeMultiplier`, `pfRatePercent`, `esiRatePercent`, `onboardingEnabled`, `onboardingPasscodeHash` (nullable), `onboardingPasscodeEnabled`
3. **onboardingSubmissions**: `referenceNo` (unique), `status` (`PENDING_REVIEW`|`CORRECTION_REQUESTED`|`APPROVED`|`REJECTED`|`SPAM`), `remarks`, `personal` (name, dob, gender, phone, email, emergencyContact, currentAddress, permanentAddress, bloodGroup, maritalStatus), `family` (fatherName, motherName, spouseName), `identity` (`aadhaarEnc`, `aadhaarHash`, `aadhaarMasked`, `aadhaarFrontKey`, `aadhaarBackKey`, `panEnc`, `panHash`, `panMasked`, `panDocKey`), `bank` (holderName, bankName, `accountEnc`, `accountHash`, `accountMasked`, `ifsc`, `branch`, `chequeKey`), `previousEmployment` (lastCompany, designation, lastSlipKey, experienceLetterKey, uan, qualification, certificateKey), `profilePhotoKey`, `declarationAccepted`, `signatureType`, `signatureValue`, `submittedIp`, `reviewedBy`, `reviewedAt`, `employeeId` (ref after approval), `deletedAt`
4. **employees**: `employeeCode` (unique, `EMP-0001`), `status` (`ACTIVE`|`EXITED`|`INACTIVE`), `onboardingId`, `personal`, `family`, `identity` (encrypted + masked + doc keys), `bank` (encrypted + masked + doc keys), `employment` (department, designation, dateOfJoining, employmentType, reportingManager), `exitInfo` (resignationDate, lastWorkingDay, settlementAmountPaise, exitRemarks), `deletedAt`
5. **salaryStructures**: `employeeId` (ref), `effectiveFrom`, `monthlyGrossPaise`, `basicPaise`, `hraPaise`, `allowancesPaise`, `pfPaise`, `esiPaise`, `ptPaise`, `tdsPaise`, `isActive`
6. **attendance**: `employeeId` (ref), `date` (`YYYY-MM-DD`), `month` (`YYYY-MM`), `status` (`PRESENT`|`ABSENT`|`HALF_DAY`|`PAID_LEAVE`|`UNPAID_LEAVE`|`WEEKLY_OFF`|`HOLIDAY`|`WFH`), `inTime`, `outTime`, `overtimeHours`, `lateMark`, `remarks`, `updatedBy` (unique index on `employeeId + date`)
7. **attendanceLocks**: `month` (`YYYY-MM`, unique), `isLocked`, `lockedBy`, `lockedAt`, `unlockedBy`, `unlockedAt`, `unlockReason`
8. **leaves**: `employeeId`, `leaveType` (`CASUAL`|`SICK`|`EARNED`|`UNPAID`), `fromDate`, `toDate`, `days`, `reason`, `status` (`PENDING`|`APPROVED`|`REJECTED`), `reviewedBy`, `reviewedAt`
9. **holidays**: `date` (`YYYY-MM-DD`, unique), `name`, `year`, `isOptional`
10. **payrollRuns**: `month` (`YYYY-MM`, unique when not deleted), `status` (`HR_DRAFT`|`SENT_TO_ACCOUNTS`|`UNDER_REVIEW`|`PARTIALLY_PAID`|`FULLY_PAID`), `totalGrossPaise`, `totalDeductionsPaise`, `totalNetPaise`, `employeeCount`, `calculatedBy`, `calculatedAt`, `sentToAccountsBy`, `sentToAccountsAt`, `returnRemarks`, `slipBatchJob` (`status`, `total`, `sent`, `failed`, `errors[]`), `deletedAt`
11. **payrollItems**: `runId`, `employeeId`, `month`, `totalDaysInMonth`, `payableDays`, `presentDays`, `halfDays`, `paidLeaveDays`, `unpaidLeaveDays`, `weeklyOffDays`, `holidayDays`, `perDayPaise`, `grossEarnedPaise`, `overtimePaise`, `bonusPaise`, `incentivesPaise`, `reimbursementsPaise`, `pfPaise`, `esiPaise`, `ptPaise`, `tdsPaise`, `advanceEmiPaise`, `latePenaltyPaise`, `otherDeductionsPaise`, `netPayPaise`, `adjustmentRemark`, `verifiedByAccounts`, `paymentStatus` (`UNPAID`|`PAID`), `paymentDate`, `paymentMode` (`BANK_TRANSFER`|`UPI`|`CHEQUE`), `utrReference`, `paidBy`, `paidAt`, `slipStatus` (`NOT_GENERATED`|`GENERATED`|`SENT`|`FAILED`), `slipFileKey`, `slipError`, `slipSentAt`, `deletedAt`
12. **notifications**: `userId` (or `targetRole`), `title`, `message`, `type`, `link`, `isRead`, `createdAt`
13. **auditLogs**: `actorId`, `actorName`, `actorRole`, `action`, `entityType`, `entityId`, `details`, `ip`, `createdAt`
14. **rateLimits**: `key` (unique), `count`, `expiresAt` (TTL index)

## 3. Page List
- `/login` — Staff & employee login + forgot password modal
- `/reset-password` — Reset password via token
- `/join` — Public permanent onboarding link (with passcode gate if enabled, 6-step form, draft auto-save, correction lookup by Ref# + Phone)
- `/dashboard` — Role-aware dashboard (Admin full KPIs/charts/pipeline; HR summary; Accounts pending payouts; Employee summary)
- `/onboarding` & `/onboarding/[id]` — HR/Admin queue, link/QR card, inline document preview, approve with salary breakup, reject, request correction, spam
- `/employees` & `/employees/[id]` — Directory, search/filter, profile, docs checklist, masked bank/ID with reveal, exit/F&F
- `/attendance` — Daily sheet, bulk actions, monthly grid, leaves, holidays, month lock, CSV import/export
- `/payroll` — HR monthly calculation, bonus/deduction adjustments with remark, Send to Accounts
- `/accounts` — Accounts received runs, verify, return to HR, mark paid (single/bulk), bank-transfer CSV, auto-generated PDF slips, Send All Slips with progress
- `/reports` — Attendance, payroll register, dept cost, PF/ESI/PT, joiners/leavers + Excel/CSV/PDF export
- `/audit-logs` — Searchable & exportable audit trail
- `/settings` — Company info, salary rules, onboarding ON/OFF & passcode, user management
- `/portal` — Employee self-service read-only portal
