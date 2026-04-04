# Shipfinex NAV Tracker Test

This project implements a real-time portfolio NAV tracking system as requested in the Shipfinex test task.

## Tech Stack
- **NestJS** (Backend API, Microservices, Event routing)
- **React (Vite+TailwindCSS)** (Frontend Dashboard)
- **MongoDB** (Persistence for Holdings, Alerts, NAV Snapshots)
- **Redis** (Real-time caching of consistent asset prices)
- **RabbitMQ** (Decoupling Price Ingestion from NAV Computation and Notifications)

## Running the Application

This is a complete stack and requires Docker.
All services including MongoDB, Redis, and RabbitMQ are configured via Docker Compose.

**1. Start the Infrastructure**
```bash
docker compose up -d
```
*Note: Wait a few seconds for RabbitMQ and MongoDB to be fully initialized.*

**2. Start the Backend (NestJS)**
```bash
cd backend
npm install
npm run start
```
*The backend API and SSE endpoint will start on `http://localhost:3000`.*

**3. Start the Frontend (React)**
```bash
cd frontend
npm install
npm run dev
```
*The React UI will start on `http://localhost:5173`.*

---

## Event-Driven Architecture (RabbitMQ)

The core of this system is an **Event-Driven Architecture** powered by **RabbitMQ**. This decoupling is what makes the system resilient:

1.  **Price & Data Ingestors**: These services listen to three different public WebSockets (Binance, CoinCap, Blockchain.info). They don't know who the users are; they simply emit `price.updated` or `blockchain.alert` events into RabbitMQ.
2.  **NAV Engine**: This service "subscribes" to those events. On every price tick, it finds ONLY the users holding that specific asset, recalculates their portfolio across all latest known prices (cached in Redis), and emits a `nav.calculated` event.
3.  **API Gateway (SSE)**: This service manages client connections. It listens for `nav.calculated` and `alert.triggered` events and pushes them directly to the user's browser via Server-Sent Events.

### Why this design?
- **Consistency**: By using a centralized event bus, we ensure that the NAV engine always works with the latest globally known prices.
- **Scalability**: We can run 10 identical instances of the `NavEngine` if the user base grows, and RabbitMQ will distribute the workload.
- **Resilience**: If one ingestor fails (e.g., Binance disconnects), the other sources (CoinCap) keep the system running without interruption.

---

## Key Features for the Test Task

- [x] **Multi-Source Logic**: Uses Binance (Mini-Ticker Stream), CoinCap (Unified Stream), and Blockchain.info (Mempool monitor).
- [x] **Whale Alerts**: A "Market Intel" feature that detects and notifies all users when > 10 BTC is moved on-chain in real-time.
- [x] **Consistently Re-calculated NAV**: Portfolios are updated atomically to ensure no partial valuations.
- [x] **Auto-Normalization**: Correctly maps `btc` symbols to `bitcoin` IDs automatically.

---

## Architectural Decisions & Tradeoffs

### 1. NAV Consistency Strategy
The spec specifically asked: *"Think carefully about what it means to compute a NAV that is consistent — and what happens when only one of several asset prices has updated since the last calculation."*

**Solution**: I implemented a **Price Caching Strategy using Redis**.
Whenever a new price tick arrives from CoinCap, the `PriceIngestionService` immediately updates the `latest_price:{asset}` key in Redis. It then triggers a RabbitMQ event. When the NAV engine computes the user's Total NAV, it retrieves the user's entire portfolio, but fetches the *latest known price* for **all** assets from Redis, not just the one that ticked. 
This ensures mathematically consistent pricing at the exact millisecond the NAV is computed, because we are using the globally synchronized "last known value" for all assets.

### 2. Microservice Architecture vs Monolith
I used NestJS Microservices (RabbitMQ). While an in-memory `EventEmitter` would have been easier to implement for a test, decoupling the systems via RabbitMQ scales much better for crypto platforms.
- `PriceIngestion` handles raw WS streams.
- `NavEngine` scales independently to handle thousands of portfolio calculations.
- `ApiModule` scales independently to handle thousands of SSE client connections.

### 3. Real-Time Streaming (SSE)
Since `StreamController` acts as a proxy between RabbitMQ backend events and the client's HTTP connection, I used `@nestjs/event-emitter`. The `ApiEventConsumer` subscribes to RabbitMQ and bridges the events to Nest's local event emitter, which seamlessly pipes directly to the `Observable` powering the Server-Sent Events (SSE) `http://localhost:3000/stream?userId=...` endpoint.

---

## Testing the Application

1. Open `http://localhost:5173` in your browser.
2. The UI is pre-filled with a User ID (`demo-user`).
3. Add a holding (e.g. Asset: `bitcoin`, Qty: `2.5`).
4. Watch the Total Portfolio NAV update in real-time as WebSocket ticks arrive from CoinCap!
5. Add an Alert (e.g. `>` $150000). The alert will trigger exactly once when crossed, and show up in the Recent Alerts panel.

