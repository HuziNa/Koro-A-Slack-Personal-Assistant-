# Slack AI Assistant - Agent Coding Guidelines

When writing code for this workspace, you must adhere to the following architecture and style guidelines strictly:

## 1. Architecture Principles

### Temporal-First Orchestration
- **Workflows are fat**: They orchestrate all business logic (e.g., reading conversation -> calling AI -> waiting for approval -> replying).
- **Slack layer is thin**: Slack Bolt handlers must ONLY validate requests, parse events, and start/signal Temporal workflows. Business logic must not live here.
- **Side effects belong in Activities**: All interactions with external services (Slack API, Gemini API, PostgreSQL, etc.) must be contained inside Temporal Activities.
- **No external calls in Workflows**: Workflows must NEVER perform HTTP requests directly. Call an Activity instead.
- **State management**: Workflow state (waiting, retries, history) lives inside Temporal. Do not duplicate workflow state into PostgreSQL.

### Database
- Use **Prisma** as the ORM.
- PostgreSQL stores application data (users, conversations, approval records, settings), not workflow execution state.

### Validation & Logging
- Validate ALL external input (Slack payloads, Gemini responses, environment variables, workflow inputs) using **Zod**.
- Use **Pino** for structured logging. Avoid `console.log` outside of quick local debugging.

## 2. Coding Style & Cleanliness

### TypeScript & Types
- **Strict typing**: Keep strict mode enabled in TypeScript.
- **Explicit types**: Prefer explicit typings over implicit assumptions.
- Avoid using `any`; use `unknown` if a type is truly dynamic, and validate it using Zod.

### Code Structure
- **Tidy Codespace**: Do not create unnecessary or messy files. Keep the file structure identical to what was defined in the README.
- **Simplicity**: Keep code simple and to the point. Avoid deeply nested logic.
- **Small functions**: Prefer composition over large classes and keep functions focused on a single responsibility.
- **Async/Await**: Always use standard `async/await` syntax instead of raw promises.

### Documentation & Comments
- Provide **proper comments** to explain *why* something is done, not just *what* is being done. 
- Ensure non-obvious logic, tricky validations, and API contracts are well-documented.

## 3. General Agent Behavior
- Do not add new frameworks or massive libraries (e.g., React, Next.js, Redis, Kafka) without explicit user permission.
- Stick to the goals: demonstrate long-running workflows, retries, and human-in-the-loop approvals with Temporal.
