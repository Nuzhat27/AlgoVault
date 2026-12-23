# AlgoVault

AlgoVault is a full-stack coding interview preparation platform for practicing DSA problems, learning coding patterns, tracking practice, scheduling reviews, and conducting mock interviews.

## 🔗 Live Demo

- **App:** [algo-vault-iota.vercel.app](https://algo-vault-iota.vercel.app/)
- **API:** [algovault-j8pm.onrender.com](https://algovault-j8pm.onrender.com)

> **Note:** the backend is hosted on Render's free tier, so it spins down after periods of inactivity. The first request after idle time may take 30–60 seconds to respond while the server wakes up.

## Features

- **Authentication:** JWT-based sign-in with protected requests
- **Problem practice:** manage and solve DSA problems in a full-page code editor
- **Coding patterns:** learn the patterns behind common interview questions
- **Progress tracking:** readiness, daily goal, streaks, charts and activity
- **Revision tools:** review scheduling, active recall, flashcards and notes
- **Focus timer:** timed practice sessions
- **Mock interviews:** mock interview sessions
- **AI evaluation:** AI-powered transcript evaluation
- **Profile:** goals, achievements, password management and data export
- **Themes:** theme support

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, React Router, Axios, Tailwind CSS |
| Backend | Node.js, Express.js, JWT |
| Database | MongoDB, Mongoose |
| Hosting | Vercel, Render, MongoDB Atlas |

## Project Structure

```text
AlgoVault/
├── frontend/     # React + Vite frontend
├── backend/      # Node.js + Express backend
├── .gitignore
└── README.md
```

## Pages

Each feature lives on exactly one page.

| Page | Route | What's there |
|---|---|---|
| Dashboard | `/dashboard` | All progress, readiness, daily goal, streaks, charts, activity |
| Practice | `/practice` | Problem library, with Revision, Active recall, Flashcards, Notes and Focus timer as tabs |
| Problem | `/practice/new`, `/practice/:id` | Full-page editor with code, AI evaluation, review schedule |
| Profile | `/profile` | Your details, goals, achievements, password and data export |

## Getting Started

### Prerequisites

- Node.js and npm
- A MongoDB database (local or MongoDB Atlas)

### 1. Backend

Create `backend/.env`:

```env
PORT=5001
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
SEED_EMAIL=your_email@example.com
CLIENT_URL=http://localhost:3001
```

Add any additional AI/API variables required by the backend.

Then start the server:

```bash
cd backend
npm install
npm run dev
```

The API runs at `http://localhost:5001`.

### 2. Frontend

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:5001/api
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

The app runs at `http://localhost:3001`.

## API Routes

The frontend communicates with the backend through `VITE_API_URL`.

| Route | Area |
|---|---|
| `/api/auth` | Authentication |
| `/api/problems` | Problems |
| `/api/patterns` | Coding patterns |
| `/api/mock-sessions` | Mock interviews |
| `/api/evaluate` | AI evaluation |

JWT authentication is used for protected requests.

## Deployment

- **Frontend:** Vercel, [algo-vault-iota.vercel.app](https://algo-vault-iota.vercel.app/)
- **Backend:** Render, [algovault-j8pm.onrender.com](https://algovault-j8pm.onrender.com)
- **Database:** MongoDB Atlas

Steps:

1. Deploy the backend to Render.
2. Add the backend environment variables in Render, setting `CLIENT_URL=https://algo-vault-iota.vercel.app` so CORS allows the frontend.
3. Deploy the frontend to Vercel.
4. In Vercel, set the API URL:

```env
VITE_API_URL=https://algovault-j8pm.onrender.com/api
```

## Security

- Never commit `.env` files or secret credentials to GitHub.
- Never expose MongoDB credentials or JWT secrets.
- Use strong production secrets.
- Configure CORS for the deployed frontend.
- Store production secrets in Render/Vercel environment variables.

## License

This project is intended for educational and personal use.