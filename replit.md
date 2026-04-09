# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **WebSocket**: ws library (on API server at `/api/ws`)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## Artifacts

### Word Duel (`artifacts/word-duel`)
A Wordle-style word-guessing game with:
- Single player mode (60-second timer, track score)
- Online multiplayer mode via WebSocket (match by entering the same 5-digit room code)

**Frontend**: React + Vite at `/`  
**WebSocket server**: at `/api/ws` (on the API server)

### API Server (`artifacts/api-server`)
Express 5 server that handles:
- REST API routes under `/api`
- WebSocket game server at `/api/ws` using `ws` library
- In-memory room management for multiplayer games

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
