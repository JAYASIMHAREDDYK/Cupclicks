# HireGraph AI — Frontend

React + Vite + Tailwind CSS + shadcn/ui + Recharts frontend for HireGraph AI.

## Environment Configuration
Copy `.env.example` to `.env`:
```env
VITE_API_BASE_URL=http://localhost:8000
VITE_MOCK_MODE=false
```
> Note: `VITE_MOCK_MODE=true` enables the isolated contract test-double adapter with a persistent warning banner. Keep `VITE_MOCK_MODE=false` for live backend integration.

## Startup & Verification
```bash
npm install
npm run dev
npm test
npm run build
```

See [DEMO.md](DEMO.md) for the 5-minute judging walkthrough.
