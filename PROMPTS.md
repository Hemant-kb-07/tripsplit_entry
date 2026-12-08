# TripSplit — Prompt Log
## AI used - Google Antigravity
## Prompt 1: Core Setup, Live Sync & Route Planner

```text
I'm building TripSplit, a mobile-friendly collaborative group trip planner and expense split web app. It's built with Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Lucide icons and Firebase (Firestore + Anonymous Auth).

1. Design & Navigation: Clean travel finance UI with white/slate cards. Green for money owed to you, red for money you owe. Within a trip you have 4 mobile tabs: Route, Expenses, Balances & Settle and Members. Loading states and toast notifications are all present.
2. Passwordless Join & Roles: Users can Create a Trip or Join via a 6 character Invite Code or link using just a Display Name (signInAnonymously) with their member ID stored in localStorage. Two roles to be set up: Trip Admin (the creator, can mark members as left, can override the expense checkboxes and can close/reopen the trip) and Member.
3. Real time sync: connect your Firestore onSnapshot listeners to trips/{tripId} and the subcollections underneath (members, stops, expenses) so that any changes are reflected across all devices instantly without having to refresh.
4. Phase 1 Screens:
   - Home Page: Create Trip form, Join by Code box and "My Trips" list.
   - Route Tab: Auto-create Origin and Destination stops, allow insertion of stops anywhere in between, editing of times/notes, deletion, reordering up/down and selection of travel mode (`Car/Cab`, `Bus`, `Train`, `Flight`, `Bike`, `Walking`) between every two consecutive stops.
   - Members Tab: copyable invite link/code, member list with join/leave dates and Admin controls to mark members as Left Trip and to adjust their join/leave dates for testing.

Make sure .env.local is not in git, add a clean firestore.rules and verify that npm run build still works.
```

## Prompt 2: Expense Engine, Late-Joiner Rules & Settlement Charts

```text
I am currently developing the Expense, Balance and Settlement, together with End of Trip Summary pages manually (no AI is used for financial calculations).
Expense and Time Filters

Define title, amount in whole paise represented by `Math.round(amount * 100)`, category (stay, food, transport, activities, shopping and other), time, who paid, whether it is a fixed expense, and how to divide costs (either equally or specific amounts). Within the filters, only show current group members at the expense time (i.e. those with joinedAt <= expenseDate, and who have not previously left prior to this expense date). Prevent non-current regular members from un-checking these, but allow the Trip Admin to do so - for example to add someone who has recently joined to a pre-existing hotel expense.
Precise Division
For equal divisions between N people, divide the amount by N and round down to the nearest integer (Math.floor(amountPaise / N)). Subsequently, allocate supplementary 1 paise to each share in order to guarantee that overall, the division is precise. For specific divisions ensure that the individual shares combine to form the overall amount.
2. Member Balances
Manually obtain each member’s Total Payment, Total Expenditure and hence Net Balance (Payments - Expenditure; and automatically accommodate self divisions).
3. Trip Closure and Settlement
Provide a "Close Trip & View Final Settlement" button and ‘Re-open Trip’ switch.
Once a trip is closed, present the Total Expenditure, Per-person Expenditure, Recharts category and daily expenditure visualisations. Furthermore, show a table of Payments and Expenditures and a condensed version of the settlement. This is generated utilising a greedy algorithm to pair debtors with creditors and thus reduce complex inter-member debt patterns to the least number of settlements required. Finally, offer a ‘Copy Settlement for WhatsApp’ button.

Investigate whether divisions are unequal, whether there are self divisions and/or latecomers. Confirm that ‘npm run build’ is successful.
```

## Prompt 3: Gemini AI Stop Tips & One-Click Demo Trip

```text
I will further add functionality on my system for both users and assessors to utilise:

1. AI Stop Tips (`/api/stop-tips`) – The test system sends a GET request to the following API endpoint: src/app/api/stop-tips/route.ts using API key: process.env.TRIPSPLIT_API_KEY and using the relevant package: @google/genai. Error handling has also been added to this function. The new button to be found on the Route page is: ‘✨ AI Stop Tips’. Upon pressing the button the system must then send GET requests so that ‘must see’ along with two local food items can be displayed. Note: this is independent of expenditure.

2. Single click Assessor Test Trip – Add a button on the homepage which says: “Try Pre-Filled Rajasthan Demo Trip”. Upon its selection a sample Rajasthan holiday should be produced and then the user must log in as: Admin Aman. Details of this trial holiday are as follows:

Delhi > (Train) > Jaipur > (Cab) > Ajmer > (Bus) > Pushkar > (Cab) > Udaipur

People: Aman [(Admin), Day 1]; Riya (Day 1); Karan (Day 1); Neha (Day 4 [joins] )

Expenditure: Jaipur hotel stay – ₹9000 (Paid by Aman, for 3 people); Day 2 evening meal – ₹2400 (Paid by Riya, for 3 people); Day 4 scooter – ₹1200 (Paid by Karan, for 4 people).

Run: npm run build and ensure that no errors appear.
```

## Prompt 4: Full Dark Mode Theme & Handwritten Header Toggle

```text
Add a full dark mode theme and a playful handwritten-style theme toggle in the top-right header bar of TripSplit:

1. Header Bar & Handwritten Callout:
   - In the top-right corner of the main header/title bar (both on the Home page and inside active Trip screens), add a sleek pill-shaped Dark Mode slider switch (with Sun/Moon icons) that toggles the `dark` class on `<html>` and persists the user's choice in `localStorage`.
   - Immediately to the left of the switch (visible when in Light Mode, hidden on very small mobile screens so the header never wraps awkwardly), add a playful, non-bold handwritten note in a cursive/handwritten Google Font saying:
     "poking white light in your eyes, switch to dark mode now"
   - Next to that text, render a small, clean hand-drawn style curved SVG arrow pointing smoothly from the end of the text right toward the dark mode switch slider.

2. Immersive Dark Mode Styling Across the App:
   - Configure Tailwind dark mode (`dark:` classes) across the Home page, Trip tabs (Route, Expenses, Balances & Settle, Members), modals, cards, inputs, and Recharts tooltips/axes using deep slate/obsidian surfaces, glowing emerald/rose accents for balances.
   - Make sure the interactive Leaflet map (if open) and all text remain high-contrast and readable in both light and dark modes.
```
