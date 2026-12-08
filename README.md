# TripSplit

**Live Deployed App:** [https://tripsplit-entry.vercel.app](https://tripsplit-entry.vercel.app)

A collaborative group trip planner and smart expense settlement web app.

---

## AI used - Google Antigravity

## How to Launch TripSplit

### Prerequisites

- **Node.js `>= 22.0.0`** (required by `@google/genai`) and **npm**
- A **Firebase** project (with Anonymous Auth & Cloud Firestore enabled)
- A **Google AI Studio** Gemini API key (optional — `/api/stop-tips` falls back gracefully if omitted)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Hemant-kb-07/tripsplit_entry.git
cd tripsplit_entry
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Firebase and Gemini API credentials:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
TRIPSPLIT_API_KEY=
```

> `.env.local` is ignored by Git via `.gitignore` and never committed. `TRIPSPLIT_API_KEY` is only read on the server inside `src/app/api/stop-tips/route.ts`.

### 3. Firebase Console Setup

In your Firebase project:
1. **Authentication → Sign-in method:** Enable **Anonymous** sign-in.
2. **Firestore Database:** Create a Firestore database and publish rules allowing authenticated (`request.auth != null`) reads/writes on `trips/{tripId}` and its subcollections (`members`, `stops`, `expenses`, `settlements`):

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /trips/{tripId} {
      allow read, write: if request.auth != null;
      match /{subcollection}/{docId} {
        allow read, write: if request.auth != null;
      }
    }
  }
}
```

### 4. Launch Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Click **"Try Pre-Filled Rajasthan Demo Trip"** on the home page to launch a ready-to-test trip immediately, or create/join your own trip.

### 5. Production Build & Launch

```bash
npm run lint
npm run build
npm run start
```

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + shadcn/ui-style components + Lucide icons
- **Backend & Real-Time Sync:** Firebase Firestore (`onSnapshot` listeners) + Firebase Anonymous Authentication (`signInAnonymously`)
- **Charts:** Recharts (`PieChart` category breakdown, `BarChart` day-wise spending)
- **AI Concierge:** `@google/genai` (`gemini-3.8-flash`) via a secure server route (`/api/stop-tips`)

---

## Screenshots

### Home Page — One-Click Rajasthan Demo Trip, Create & Join
![TripSplit Home Page](./screenshots/Screenshot%202026-12-07%20230401.png)

### Route Tab — Multi-Stop Planner, Travel Modes & AI Stop Tips
![TripSplit Route Tab](./screenshots/Screenshot%202026-12-07%20230423.png)

### Expenses Tab — Exact Paise Splits & Late-Joiner Rules
![TripSplit Expenses Tab](./screenshots/Screenshot%202026-12-07%20230431.png)

### Balances & Settle Tab — Net Balance & Minimized Settlement Plan
![TripSplit Balances and Settle Tab](./screenshots/Screenshot%202026-12-07%20230442.png)

### Members Tab — Invite Code, Roles & Join/Leave Date Controls
![TripSplit Members Tab](./screenshots/Screenshot%202026-12-07%20230457.png)

---

## Core Architecture & Deterministic Financial Math

All monetary calculations are executed **exclusively in deterministic TypeScript** (`src/lib/settlement.ts`) — AI is never used for money math.

### 1. Exact Integer-Paisa Storage & Rounding

- Every expense amount and exact share is converted and stored in **integer paise** (`Math.round(amount * 100)`), eliminating IEEE-754 floating-point drift.
- **Equal Splits across $N$ participants:**
  - Base share per participant: `Math.floor(amountPaise / N)`
  - Leftover remainder: `remainder = amountPaise % N`
  - Participants are sorted deterministically by member ID, and the first `remainder` participants receive `+1` paisa each.
  - This guarantees `sum(shares) === amountPaise` to the exact paisa.
- **Exact Amounts Split:** Validates that the sum of per-member paise shares matches `amountPaise` before saving.

### 2. Late-Joiner & Left-Member Eligibility Rule

- Each member tracks `joinedAt` (`YYYY-MM-DD`), `leftAt` (`YYYY-MM-DD | null`), and `status` (`active | left`).
- When adding or editing an expense on `expenseDate`:
  - `isMemberEligibleOnDate(member, expenseDate)` checks `member.joinedAt <= expenseDate` and `expenseDate <= member.leftAt` (or `member.status === "active"`).
  - Eligible members are automatically checked; late joiners or members who already left are unchecked and locked for regular members.
  - **Admin Override:** Trip Admins can toggle **Admin Override** in the Add/Edit Expense modal to manually include or exclude any member (for example, adding a late joiner to a pre-booked hotel stay).

### 3. Live Balances & Greedy Debt Simplification

- For each member:
  - `Paid`: Total integer paise paid across all expenses.
  - `Consumed`: Total integer paise of their computed shares across all expenses.
  - `Net Balance = Paid - Consumed` (positive in emerald green = owed to them; negative in rose red = they owe).
- **Minimized Settlement Plan (`simplifyDebtsFromNets`):**
  - Separates members into creditors (`net > 0`) and debtors (`net < 0`), sorted descending by magnitude.
  - Repeatedly matches the largest debtor with the largest creditor for `min(debtorAmount, creditorAmount)` paise.
  - Eliminates circular debts (e.g., `A → B → C → A`) into the minimum number of direct transfers.

---

## Key Features

- **Passwordless Join & Multi-Tab Live Sync:** Create a trip or join with a 6-character invite code or link using only a Display Name (`signInAnonymously`). Changes sync live across open tabs via Firestore `onSnapshot` listeners.
- **Interactive Route Builder:** Auto-created Origin and Destination stops, insert stops between any two consecutive stops, edit arrival/departure times, duration, and notes, reorder stops up/down, delete stops, and select travel modes (`Car/Cab`, `Bus`, `Train`, `Flight`, `Bike`, `Walking`) between every leg.
- **Members Management:** Copyable 6-character join code and invite link, role badges (`Admin` / `Member`), and Admin controls to mark members as **Left Trip** or edit join/leave dates to test late-joiner and early-exit splits.
- **Close Trip & End-of-Trip Analysis:** Admin button **"Close Trip & View Final Settlement"** locks edits and reveals Total Trip Cost, Per-Person Average, Recharts **Category Breakdown** & **Day-Wise Spending** charts, **Paid vs. Consumed Table**, and the **Minimized Settlement Plan**.

---

## Extra Features Implemented (Bonus)

- **Gemini AI Stop Tips (`/api/stop-tips`):** Click **"✨ AI Stop Tips"** on any stop in the Route tab to fetch 3 places to visit and 2 local foods powered by `gemini-3.8-flash` via a secure server route using `TRIPSPLIT_API_KEY` (with graceful offline fallback).
- **One-Click Rajasthan Demo Trip:** Click **"Try Pre-Filled Rajasthan Demo Trip"** on the home page to launch a ready-to-test trip logged in as Admin **Aman** with:
  - **Route:** `Delhi → (Train) → Jaipur → (Car/Cab) → Ajmer → (Bus) → Pushkar → (Car/Cab) → Udaipur`
  - **Members:** Aman (Admin, Day 1), Riya (Day 1), Karan (Day 1), Neha (joined Day 4)
  - **Expenses:** Jaipur Hotel ₹9,000 (Aman, split 3 ways), Day 2 Dinner ₹2,400 (Riya, split 3 ways), Day 4 Scooter ₹1,200 (Karan, split all 4 ways)
- **Copy Settlement for WhatsApp:** One-click **"Copy Settlement for WhatsApp"** button in the Balances & Settle tab formats total spend, per-person average, Paid vs. Consumed summary, and minimized transfer instructions for instant group sharing.
- **Reopen Trip Toggle:** Admin **"Reopen Trip"** button unlocks a closed trip back to active state for quick evaluator testing of edits, late-joiner overrides, and settlement recalculation.
- **Full Dark Mode & Handwritten Header Toggle:** Immersive dark theme (`slate-950` / `slate-900` surfaces, `slate-800` borders, dark-mode Recharts tooltips/axes, and glowing emerald/rose accents) toggled via a persistent Sun/Moon pill switch in the top-right header bar—paired in Light Mode with a playful `Caveat` handwritten callout (*"poking white light in your eyes, switch to dark mode now"*) and a curved hand-drawn SVG arrow.

---

## Procedure

**Planning and Cloud Setup:** To begin with, I first started the process of decomposition of the basic problem – that is, multi-stop routing, discounting the late-joiners' cost and exact debt splitting before actually coding anything. For the backend of this project, I went ahead to Firebase Console to create a new project, turn on Anonymous Authentication (to make sure that my friends and evaluators can join rides simply with the use of their display name) and created a Cloud Firestore database.

**AI API Configuration:** In order to provide local travel suggestions at the respective stop point without having to calculate any costs, I went to Google AI Studio to get a free Gemini API key. All keys for Firebase and Gemini were stored securely in my `.env.local` file.

**Build & Deployment:** Google Antigravity was used in order to scaffold the entire Next.js app module by module – from start with real time routing, followed by the deterministic cost splitting and settlement algorithm and lastly the interactive map and one-click trip from Rajasthan. The project was then pushed to GitHub post verification and deployed live using Vercel.
