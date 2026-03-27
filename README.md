# Collaborative Document Store

Production-grade collaborative wiki backend built with Node.js, Express, MongoDB, and Docker. This service supports conflict-safe editing with optimistic concurrency control, revision history, text search, and analytics-ready data structures.

## Project Overview

This API powers a collaborative document platform where multiple users can read and edit documents safely.

Key capabilities:
- Dockerized local and deployment-ready setup
- MongoDB document model with text search indexing
- Automatic first-run seeding with 1000+ documents
- Mixed-schema compatibility on reads for legacy author format
- Optimistic Concurrency Control (OCC) using a strict `version` field
- Revision history tracking with capped history windows
- Conflict simulation endpoint for QA and demos
- Pagination and relevance-sorted full-text search
- Security middleware, rate limiting, logging, and cache support

## Tech Stack

- Node.js
- Express
- MongoDB + Mongoose
- Docker + Docker Compose
- Helmet, CORS, Morgan, express-rate-limit
- Redis (optional, with in-memory cache fallback)

## Setup Instructions

### 1. Clone

```bash
git clone <your-repo-url>
cd collab-doc-store
```

### 2. Configure env

```bash
cp .env.example .env
```

### 3. Run with Docker

```bash
docker compose up --build
```

### 4. Access API

- Base URL: `http://localhost:3000`
- Health: `GET http://localhost:3000/health`
- Documents API base: `http://localhost:3000/documents`

## API Documentation

Response format:

```json
{
  "success": true,
  "data": {}
}
```

Error format:

```json
{
  "success": false,
  "error": {
    "message": "...",
    "details": {}
  }
}
```

### 1) List Documents

- Method: `GET`
- URL: `/documents?page=1&limit=10&search=mongodb`
- Notes:
  - `page` and `limit` are optional
  - `search` uses MongoDB `$text`
  - Sorted by text score when searching, otherwise by `metadata.createdAt` desc

Example response:

```json
{
  "success": true,
  "data": {
    "total": 1000,
    "page": 1,
    "limit": 10,
    "results": []
  }
}
```

### 2) Get Document by Slug

- Method: `GET`
- URL: `/documents/:slug`

Example response:

```json
{
  "success": true,
  "data": {
    "_id": "65f0e8f2a12bcd0012345678",
    "slug": "mongodb-occ-guide",
    "title": "MongoDB OCC Guide",
    "version": 3,
    "metadata": {
      "author": {
        "id": "user-123",
        "name": "Jane Doe",
        "email": "jane@example.com"
      }
    }
  }
}
```

### 3) Create Document

- Method: `POST`
- URL: `/documents`
- Body:

```json
{
  "title": "Collaborative Editing with OCC",
  "content": "Document body...",
  "tags": ["mongodb", "backend", "occ"],
  "author": {
    "id": "user-900",
    "name": "John Editor",
    "email": "john@example.com"
  }
}
```

Legacy compatibility body is also supported:

```json
{
  "title": "Legacy Author Input",
  "content": "Document body...",
  "tags": ["mongodb"],
  "authorName": "John Editor",
  "authorEmail": "john@example.com",
  "authorId": "user-900"
}
```

Example response:

```json
{
  "success": true,
  "data": {
    "slug": "collaborative-editing-with-occ",
    "version": 1,
    "revision_history": [
      {
        "version": 1,
        "contentDiff": "Initial document creation"
      }
    ]
  }
}
```

### 4) Update Document with OCC

- Method: `PUT`
- URL: `/documents/:id`
- Body:

```json
{
  "version": 1,
  "title": "Collaborative Editing with OCC v2",
  "content": "Updated body...",
  "tags": ["mongodb", "backend", "occ", "versioning"]
}
```

Success response:

```json
{
  "success": true,
  "data": {
    "version": 2
  }
}
```

Conflict response:

```json
{
  "success": false,
  "error": {
    "message": "Version conflict",
    "details": {
      "latest": {
        "version": 2
      }
    }
  }
}
```

### 5) Delete Document

- Method: `DELETE`
- URL: `/documents/:id`

Example response:

```json
{
  "success": true,
  "data": {
    "message": "Document deleted successfully"
  }
}
```

### 6) Document History

- Method: `GET`
- URL: `/documents/:id/history`
- Returns latest-first revision entries.

### 7) Simulate OCC Conflict

- Method: `POST`
- URL: `/documents/:id/simulate-conflict`
- Returns deterministic first-success/second-conflict result.

## Manual Testing Scenarios

Use the included Postman collection:

- File: `postman/Collaborative-Document-Store.postman_collection.json`

Coverage included:
- `GET /documents` pagination and search
- `GET /documents/:slug` valid and invalid slug
- `POST /documents` valid and invalid payload
- `PUT /documents/:id` success, version conflict, missing version
- `DELETE /documents/:id` valid and invalid id
- OCC parallel conflict simulation endpoint
- Edge cases: invalid ObjectId, empty body, large content, missing required fields

## OCC Explanation

Optimistic Concurrency Control avoids lost updates by enforcing version matching.

Flow:
1. Client reads document at version `n`.
2. Client sends update with `version: n`.
3. Server performs atomic update with filter `{ _id, version: n }`.
4. If matched, update succeeds and version increments to `n+1`.
5. If no match, server returns `409` with latest document for merge/retry.

This design prevents overwriting another editor's recent changes.

## Example Workflow

1. Create document with `POST /documents`.
2. Read it with `GET /documents/:slug`.
3. Update with `PUT /documents/:id` using current version.
4. Trigger stale update using old version to get `409` conflict.
5. Resolve by reading latest document and retrying with latest version.

## Sample Responses (Screenshots Section)

Add screenshots in a GitHub repo folder such as `docs/screenshots/`:
- Documents list response
- OCC conflict response
- History response
- Simulate conflict response

(Portable JSON examples are already included in this README and Postman collection.)

## Folder Structure

```text
collab-doc-store/
  config/
    db.js
    env.js
  controllers/
    analyticsController.js
    documentController.js
    searchController.js
  middleware/
    errorHandler.js
    rateLimiter.js
    requestLogger.js
  models/
    Document.js
  postman/
    Collaborative-Document-Store.postman_collection.json
  routes/
    analyticsRoutes.js
    documentRoutes.js
    documents.js
    searchRoutes.js
  scripts/
    migrate_author_schema.js
    seed.js
  utils/
    apiResponse.js
    cache.js
    slugify.js
  .env.example
  docker-compose.yml
  Dockerfile
  package.json
  server.js
```

## Production Hardening Included

- Helmet for baseline security headers
- CORS configuration by env
- Morgan request logging
- JSON body limit by env (`JSON_LIMIT`)
- Rate limiting on `/documents` endpoints
- Environment validation at startup
- Centralized 404 and error handlers

## Caching

- Cache backend supports:
  - `CACHE_MODE=redis` with `REDIS_URL`
  - fallback `CACHE_MODE=memory`
- Cached endpoints:
  - `GET /documents`
  - `GET /documents/:slug`
- Automatic cache invalidation on:
  - `POST /documents`
  - `PUT /documents/:id`
  - `DELETE /documents/:id`

## Migration Script

Run background author-schema migration:

```bash
npm run migrate:author
```

## Future Improvements

- Add automated integration tests (Jest + Supertest)
- Add structured application logger (pino/winston)
- Add OpenAPI/Swagger documentation
- Add distributed tracing and metrics
- Add authentication and role-based access control
- Add worker queue for asynchronous revision diff generation


Demo video:
https://drive.google.com/file/d/1qVBfzkmstaOv3iYMBbIo1Eup7_9_H-J7/view?usp=sharing

Live video:
https://drive.google.com/file/d/1ELoE6GgMmO8H3DDgNi0vbf4WZMWzLv_j/view?usp=sharing

Author
Kanumilli Poojitha