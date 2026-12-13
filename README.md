# Tres Tindahan: Dockerized Sari-Sari Store Inventory System

A web-based inventory system for a small sari-sari store, packaged and deployed with Docker.
Store staff can add, view, search, edit and delete products, record stock coming in (restocks) and going out (sales), and see low-stock warnings and the total inventory value.

**IT 120 – Integrative Programming and Technologies 2 · Final Project · 1st Semester, SY 2026–2027**
College of Computing and Information Sciences, Caraga State University

**Group members:** Paul Albaciete · Jude Amancio · Urvin Montero

## Technologies

| Part | Technology |
| --- | --- |
| Web application | Node.js 20, Express 4 |
| Database | PostgreSQL 16 |
| Front end | HTML, CSS, JavaScript, Bootstrap 5, Font Awesome |
| Containers | Docker, Docker Compose |
| Design pattern | Repository pattern |

## Architecture

```
Web browser ──► web container (Node.js + Express, port 3000) ──► db container (PostgreSQL, port 5432)
 localhost:8080        published as 8080 on your computer          internal only, data in the "pgdata" volume
```

- The browser reaches the app through the mapped port `8080 → 3000`.
- The app reaches the database by its service name `db` on the Compose network.
- The database port is **not** published, so only the app can reach it.
- Product data is stored in the named volume `pgdata`, so it survives restarts and `docker compose down`.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows/macOS) or Docker Engine with the Compose plugin (Linux)
- Git (to clone the repository)

Check that Docker is ready:

```bash
docker --version
docker compose version
```

## Build and run

1. **Clone the repository**

   ```bash
   git clone https://github.com/notechyb11/IT120-FINALS.git
   cd IT120-FINALS
   ```

2. **Create your `.env` file** from the example, then open it and set your own `DB_PASSWORD`:

   ```bash
   cp .env.example .env        # macOS / Linux
   copy .env.example .env      # Windows (Command Prompt or PowerShell)
   ```

   `.env` is in `.gitignore`, so the real password is never pushed to GitHub.

3. **Build and start both containers**

   ```bash
   docker compose up --build -d
   ```

4. **Open the app** at <http://localhost:8080>

   On first start the app creates its tables and adds six sample products.

5. **Check that everything is running**

   ```bash
   docker compose ps
   ```

   Both `web` and `db` should show `Up` (and `db` should show `healthy`).
   The health check at <http://localhost:8080/api/health> shows `"database":"connected"`.

## Environment variables

Set in `.env` and passed to the containers by `compose.yaml`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DB_NAME` | `tindahan` | Database name |
| `DB_USER` | `tindahan` | Database user |
| `DB_PASSWORD` | *(required)* | Database password |
| `WEB_PORT` | `8080` | Port on your computer for the browser |
| `STORE_NAME` | `Tres Tindahan` | Name shown in the app header |
| `LOW_STOCK_THRESHOLD` | `5` | Stock at or below this number is marked "Low" |

## Useful Docker commands

| Purpose | Command |
| --- | --- |
| Build the image only | `docker build -t tres-tindahan:1.0 .` |
| List images | `docker images` |
| Start everything | `docker compose up --build -d` |
| Show running services | `docker compose ps` |
| Show all containers | `docker ps -a` |
| Follow the app's logs | `docker compose logs -f web` |
| Inspect the app container | `docker inspect tres-tindahan-web-1` |
| Stop / start the app only | `docker compose stop web` / `docker compose start web` |
| Open the database shell | `docker compose exec db psql -U tindahan -d tindahan` |
| List volumes | `docker volume ls` |
| Stop and remove containers (keeps data) | `docker compose down` |
| Remove containers **and delete all data** | `docker compose down -v` |

### Showing that data persists

1. Add a product in the browser.
2. Run `docker compose down` (the containers are removed).
3. Run `docker compose up -d` and refresh the page. The product is still there, because it is stored in the `pgdata` volume.

## Project structure

```
tres-tindahan/
├── compose.yaml                   # web + db services, pgdata volume
├── Dockerfile                     # image for the web app
├── .dockerignore                  # files kept out of the image
├── .env.example                   # template for your .env
├── package.json / package-lock.json
├── public/                        # front end (HTML, CSS, JavaScript)
│   ├── index.html
│   ├── styles.css
│   ├── app.css
│   └── app.js
└── src/
    ├── server.js                  # starts the app and connects the layers
    ├── config.js                  # reads environment variables
    ├── db.js                      # PostgreSQL connection pool and transactions
    ├── migrate.js                 # creates tables and sample data
    ├── routes/api.js              # HTTP routes (REST API)
    ├── services/InventoryService.js       # business rules
    └── repositories/
        ├── ProductRepository.js           # all SQL for products
        └── TransactionRepository.js       # all SQL for stock movements
```

## Software design pattern: Repository

All database access lives in **repository classes**. `ProductRepository` and `TransactionRepository` are the only files that contain SQL.
The `InventoryService` holds the business rules (for example, "you cannot sell more than you have") and asks the repositories to load and save data. The API routes only handle HTTP and call the service.

```
Routes (api.js) ──► InventoryService ──► ProductRepository ──► PostgreSQL
                                     └─► TransactionRepository ─┘
```

This keeps each layer focused on one job: switching databases or changing a query only touches the repositories, and the business rules can be read without any SQL in the way. Full details are in the project documentation.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | App and database status |
| GET | `/api/summary` | Product count, units, inventory value, low/out of stock |
| GET | `/api/products?search=&category=` | List, search and filter products |
| GET | `/api/products/:id` | One product |
| POST | `/api/products` | Add a product |
| PUT | `/api/products/:id` | Update a product |
| DELETE | `/api/products/:id` | Delete a product |
| POST | `/api/products/:id/stock` | Stock in or out: `{"type":"in"\|"out","quantity":5,"note":"..."}` |
| GET | `/api/transactions?limit=10` | Recent stock movements |

## Troubleshooting

- **`required variable DB_PASSWORD is missing a value`**: you skipped step 2. Create `.env` from `.env.example`.
- **Port 8080 is already in use**: change `WEB_PORT` in `.env` (for example to `8081`) and open that port instead.
- **The page shows "Database not reachable"**: run `docker compose logs db` and `docker compose logs web` to see why.
- **Start over with an empty database**: `docker compose down -v`, then `docker compose up --build -d`.

