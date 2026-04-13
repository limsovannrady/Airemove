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

## Telegram Bot (`telegram-bot/`)

A Telegram bot that removes image backgrounds. Users send a photo and receive the processed image with the background removed.

- **Library**: `node-telegram-bot-api` for Telegram API, `@imgly/background-removal-node` for AI-powered background removal
- **Entry point**: `telegram-bot/src/bot.ts`
- **Secret**: `TELEGRAM_BOT_TOKEN` (from @BotFather)
- **Workflow**: "Telegram Bot" — runs via `pnpm --filter @workspace/telegram-bot run dev`

### Bot Commands
- `/start` — Welcome message
- `/help` — Usage instructions
- Send any photo or image document to remove its background

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/telegram-bot run dev` — run Telegram bot

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
