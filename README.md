# Slack AI Assistant with Temporal

## Project Vision

This project is a **learning-first prototype** designed to demonstrate how Temporal can orchestrate durable AI workflows inside Slack.

The objective is **not** to build another chatbot. The objective is to showcase long-running workflows, retries, human approval, workflow visibility, and resilient AI orchestration.

The entire application should be designed around Temporal being the source of workflow execution.

---

# Core User Flow

```
User sends a Slack message
            │
            ▼
Slack Bolt receives event
            │
            ▼
Start Temporal Workflow
            │
            ▼
Read thread context
            │
            ▼
Call Gemini
            │
            ▼
AI creates draft response
            │
     Confidence Check
       │         │
       │         │
       ▼         ▼
Auto Reply   Wait For Human Approval
                   │
                   ▼
         Slack Interactive Buttons
                   │
                   ▼
             Temporal Signal
                   │
                   ▼
            Resume Workflow
                   │
                   ▼
             Post Final Reply
```

---

# Primary Goal

This repository exists primarily to learn and demonstrate Temporal.

Every architectural decision should highlight Temporal's strengths rather than hide it.

Examples:

* Long running workflows
* Durable execution
* Human-in-the-loop approvals
* Signals
* Queries
* Activities
* Retries
* Timeouts
* Workflow replay
* Observability

---

# Tech Stack

## Runtime

* Node.js 22 LTS
* TypeScript
* pnpm

---

## Workflow Engine

Temporal OSS

Run locally.

No Temporal Cloud during development.

---

## Slack

Slack Bolt SDK

Responsibilities:

* Receive Events API requests
* Receive interactive button clicks
* Send replies
* Start workflows
* Send workflow signals

Business logic should NOT live inside Bolt handlers.

---

## AI

Google AI Studio

Gemini API

Authentication:

```
GEMINI_API_KEY=...
```

The API key should be stored in `.env`.

Gemini should only be called inside Activities.

Workflows must never perform HTTP requests directly.

---

## Database

PostgreSQL (local)

Managed using Docker.

ORM:

Prisma

Although Temporal stores workflow execution history, PostgreSQL will store application data.

Examples:

* Slack users
* Conversations
* Approval records
* Analytics
* Settings
* Feedback
* Audit information

The database should never replace Temporal.

Temporal should never replace the database.

Each has a different responsibility.

---

## Validation

Zod

Every external input should be validated.

Examples:

* Slack payloads
* Gemini responses
* Environment variables
* Workflow inputs

---

## Logging

Pino

Logs should be structured.

Avoid console.log outside quick debugging.

---

# Infrastructure

Docker Compose should run:

* PostgreSQL
* Temporal Server
* Temporal UI

The Node application can run directly from the terminal during development.

---

# Folder Structure

```
slack-ai-temporal/

src/

    activities/

        slack/

        gemini/

        database/

    workflows/

    slack/

    services/

    lib/

    types/

    config/

    worker.ts

    client.ts

    server.ts

prisma/

docker/

.env

docker-compose.yml

README.md
```

---

# Architecture Principles

## 1. Thin Slack Layer

Slack handlers should only:

* validate request
* parse event
* start workflow
* signal workflow

Nothing more.

---

## 2. Fat Workflows

Workflows should orchestrate business logic.

Example:

```
Receive message

↓

Read conversation

↓

Call Gemini

↓

Need approval?

↓

Wait

↓

Resume

↓

Post reply
```

---

## 3. Activities Perform Side Effects

Activities are responsible for:

* Slack API
* Gemini API
* PostgreSQL
* Future external APIs

Activities may fail.

Temporal retries them automatically.

---

## 4. Never Call External APIs Inside Workflows

Incorrect:

```
Workflow

↓

fetch()

↓

Gemini
```

Correct:

```
Workflow

↓

Gemini Activity

↓

Gemini
```

---

## 5. Workflow State Lives In Temporal

Workflow progress belongs inside Temporal.

Examples:

* waiting for approval
* retry count
* timers
* execution history

Do not duplicate workflow state inside PostgreSQL.

---

# Environment Variables

```
SLACK_BOT_TOKEN=

SLACK_SIGNING_SECRET=

SLACK_APP_TOKEN=

TEMPORAL_ADDRESS=localhost:7233

DATABASE_URL=

GEMINI_API_KEY=
```

---

# Initial Milestones

## Milestone 1

Temporal running locally.

Goals:

* Worker starts
* Client connects
* Hello World workflow

---

## Milestone 2

Slack integration.

Goals:

* Receive DM
* Start workflow
* Reply with placeholder

---

## Milestone 3

Gemini integration.

Goals:

* Read thread
* Send prompt
* Return AI response

---

## Milestone 4

Human approval.

Goals:

Workflow pauses.

Manager receives Slack message containing:

* AI draft
* Approve button
* Reject button
* Edit button

Button click sends a Temporal Signal.

Workflow resumes.

---

## Milestone 5

Database integration.

Persist:

* users
* conversations
* approvals
* analytics

Database is not required for workflow execution.

---

## Milestone 6

Workflow visibility.

Demonstrate inside Temporal UI:

* execution graph
* retries
* history
* signals
* timers

This is a key part of the demo.

---

# Future Enhancements

Potential additions:

* RAG over company documentation
* Semantic search
* Multiple AI providers
* Confidence scoring
* Approval routing
* Multi-workspace support
* Dashboard
* Metrics
* Cost tracking

---

# Non Goals

Avoid adding unnecessary complexity.

Do not add:

* Next.js
* React frontend
* Microservices
* Kubernetes
* Redis
* Authentication beyond Slack
* Vector database

until the prototype is complete.

---

# Coding Guidelines

* Prefer composition over large classes.
* Keep functions small and focused.
* Use async/await.
* Avoid deeply nested logic.
* Use strict TypeScript.
* Use descriptive names.
* Prefer explicit types.
* Validate every external input.
* Write code that is easy to demonstrate during a live presentation.

---

# What Makes This Project Successful

A successful demo should show the following sequence:

1. User messages the Slack bot.
2. A Temporal workflow starts.
3. The workflow gathers context.
4. Gemini generates a draft.
5. The workflow pauses awaiting approval.
6. A manager approves from Slack.
7. A Temporal Signal resumes the workflow.
8. The final response is posted.
9. The entire execution is visible in the Temporal UI.

The audience should leave understanding that Temporal is orchestrating the entire lifecycle—not simply acting as a task queue.
