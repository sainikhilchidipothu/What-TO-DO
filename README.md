# What-TO-DO

[![CI](https://github.com/sainikhilchidipothu/What-TO-DO/actions/workflows/ci.yml/badge.svg)](https://github.com/sainikhilchidipothu/What-TO-DO/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Stay on top of every deadline, build habits that last, and get through your day with focus. Goals, tasks, classes and journaling in one place. Free, works offline, no account needed.

🔗 **Live app:** [what-to-do-nu.vercel.app](https://what-to-do-nu.vercel.app/)

## Features

- **Goals & habits** with streaks, categories, and daily check-ins
- **Mid-year / future-dated goals** — give a goal a start date so it stays out of your way (and out of your streak math) until it's actually time to focus on it
- **Tasks** with priority, due dates, subtasks, and class linking
- **Semester setup** so class indicators stay inside the dates you set
- **Class schedule** that shows today's classes at a glance
- **Pomodoro timer** with focus and break sessions
- **Daily journal** for each day
- **Year & month calendar views** with completion heatmap
- **Vacation mode** to pause tracking during breaks
- **XP & levels**, earn XP for completing tasks
- **Keyboard shortcuts** for power users
- **Responsive design** that works on desktop, tablet, and mobile
- **Offline-first**, everything saves to your browser by default — no account required, no tracking
- **Optional account sync** — sign in with an email link to keep your data in sync across devices (see [cloud sync setup](docs/SUPABASE_SETUP.md))
- **Import / export** your data as a JSON backup at any time
- **Recurring tasks** — daily, weekly, or selected weekdays (for example Mon/Wed/Fri)
- **Browser reminders** for due tasks, Pomodoro completion, and classes starting in 10 minutes
- **Push reminders when the app is closed** (optional, with account sync; see [push setup](docs/PUSH_REMINDERS.md))
- **Weekly review** with completed work, top-three wins, next-week planning, streak context, GPA, and study hours by class
- **Command palette** with `Cmd/Ctrl+K` and a five-second undo for deletes
- **Daily top three**: star up to three tasks that must get done today. The streak only grows on days when all of them are finished
- **Focus mode**: a full-screen timer for one task, with everything else hidden. Mark the task done without leaving it
- **End-of-day review**: at 8pm, every task still open today gets a decision: finish it or move it to tomorrow
- **Focus stats**: hours of focus per day, per task and per class in the weekly review

## Tech Stack

- React 18
- Vite
- Tailwind CSS
- Vitest for testing
- localStorage for persistence

## Run Locally

```bash
git clone https://github.com/sainikhilchidipothu/What-TO-DO.git
cd What-TO-DO
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Build for Production

```bash
npm run build
```

## Run Tests

```bash
npm test
```

## Keyboard Shortcuts

- `Ctrl+N` for a new goal
- `Ctrl+T` for a new task
- `Ctrl+J` for a new journal entry
- `Cmd/Ctrl+K` to search task, goal, class, and journal actions
- `← →` to navigate months
- `Esc` to go back or close

## Project Structure

```
src/
├── components/   # UI components
├── hooks/        # Custom React hooks
├── utils/        # Pure helpers (dates, streaks, semester logic)
├── __tests__/    # Unit tests
├── App.jsx       # App orchestrator
├── theme.js      # Shared style tokens
└── constants.js  # App constants
```

## Optional cloud sync

By default the app is fully offline and needs no setup. To enable accounts and
cross-device sync, follow [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) and
add your Supabase keys to a local `.env.local` (see `.env.example`).

## Feedback

Found a bug or have a suggestion? Open an issue or send a PR.

## License

MIT — see [LICENSE](LICENSE).
