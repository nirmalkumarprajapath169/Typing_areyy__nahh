# Typing Arena

Typing Arena is a React/Vite client with an Express and Socket.IO backend.

## Race experience

- English passages keep each word together when wrapping, and the visible passage follows the typing cursor line by line.
- Code passages retain their indentation and line breaks. The hidden typing input drives character feedback, caret movement, and multiplayer progress.
- The race screen shows live WPM, accuracy, player progress, and other players' passage cursors. Completed results rank players by `WPM × (accuracy / 100)`, with an 80% accuracy minimum.
- Passage, player, stats, and results areas use soft white gradients over the light blue background. Their styling adapts to desktop and mobile widths.
- Rooms, ready state, countdown, passage selection, race progress, and completion are managed by the Socket.IO backend. Room and result data are kept in memory while the backend runs.

## Run locally

1. Install the root, server, and client dependencies (`npm install`, `npm --prefix server install`, and `npm --prefix client install`).
2. Copy `server/.env.example` to `server/.env` and adjust the local server settings if needed.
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

Active room state is held in backend memory, so rooms are lost when the server restarts or sleeps. Race results are not stored after a room is closed.
