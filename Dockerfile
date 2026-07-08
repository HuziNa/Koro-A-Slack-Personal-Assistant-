FROM node:22-slim

# Enable corepack for pnpm
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml* ./

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY . .

# Generate Prisma client (uncomment once Prisma schema is created)
# RUN pnpm prisma generate

# Build TypeScript code (if a build step is added later)
# RUN pnpm tsc

# Start the application
CMD ["pnpm", "tsx", "src/server.ts"]
