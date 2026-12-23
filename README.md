# Typing Arena

Typing Arena is a React/Vite client with an Express and Socket.IO backend.

## Run locally

1. Install the root, server, and client dependencies (`npm install`, `npm --prefix server install`, and `npm --prefix client install`).
2. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` to a local MongoDB URL or an Atlas connection string. The server still runs races if MongoDB is unavailable; results are only saved while the database is connected.
3. Start both apps with `npm run dev`.
4. The Vite client defaults to `http://localhost:5000` when `VITE_SOCKET_URL` is unset.

You can override the client URL by creating `client/.env.local`:

```env
VITE_SOCKET_URL=http://localhost:5000
```

## Production deployment

- The Socket.IO backend is deployed at `https://typing-arena-backend-yfcm.onrender.com`.
- The client defaults to that URL for production builds. To override it in GitHub Actions, define the repository Actions variable `VITE_SOCKET_URL` with the backend origin, without a trailing slash.
- Set the backend `CLIENT_URL` environment variable to `https://nirmalkumarprajapath169.github.io`. This is the browser origin for the project Pages site; it does not include `/Typing_areyy__nahh`.
- The client and server allow WebSocket and HTTP polling transports.
- Deploy the frontend through the Pages workflow in `.github/workflows/deploy-pages.yml`.
- Set `MONGODB_URI` in the Render backend service's Environment settings. Keep the URI out of Git. Render restarts/redeploys the service after applying environment changes.
- `GET /api/results?limit=20` returns the most recent completed races (maximum 100). It returns HTTP 503 while MongoDB is unavailable.

Active room state is held in backend memory, so rooms are lost when the server restarts or sleeps. Completed results are stored in MongoDB when `MONGODB_URI` is configured and available.
