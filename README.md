![github-background](https://github.com/user-attachments/assets/f728f52e-bf67-4357-9ba2-c24c437488e3)

<div align="center">
  <h3 align="center">Kanlibre</h3>
  <p>Free, unlocked, local-first Kan — with a desktop app.</p>
  <p><em>A fork of <a href="https://github.com/kanbn/kan">kanbn/kan</a> with every paywall removed, new features added, and a Tauri desktop shell. All original Kan functionality is preserved. Licensed under AGPLv3, same as upstream.</em></p>
</div>

<p align="center">
  <a href="https://kan.bn/kan/roadmap">Roadmap</a>
  ·
  <a href="https://kan.bn">Website</a>
  ·
  <a href="https://docs.kan.bn">Docs</a>
  ·
  <a href="https://github.com/kanbn/kan/discussions">Discussions</a>
</p>

<div align="center">
  <a href="https://github.com/kanbn/kan/blob/main/LICENSE"><img alt="License" src="https://img.shields.io/badge/license-AGPLv3-purple"></a>
</div>

## Features

- **Board Visibility**: Control who can view and edit your boards
- **Workspace Members**: Invite members and collaborate with your team
- **Trello Imports**: Easily import your Trello boards
- **Labels & Filters**: Organise and find cards quickly
- **Comments**: Discuss and collaborate with your team
- **Activity Log**: Track all card changes with detailed activity history
- **Templates**: Save time with reusable custom board templates
- **Integrations (coming soon)**: Connect your favourite tools

See our [roadmap](https://kan.bn/kan/roadmap) for upcoming features.

## Why Kanlibre

Self-hosting upstream Kan already unlocks the paid gates, but you still have to strip the cloud code paths yourself, wire up storage, and live in a browser tab. Kanlibre ships all of that done, plus features Trello users miss.

### New features

- **Card covers** — colour swatch or image cover on every card, visible on tiles and in the card modal
- **Timeline view** — boards, calendar, and a 6-week timeline with unscheduled lane and click-through
- **Checklist upgrades** — assignees and due dates per item, overdue highlighting
- **Board wallpapers** — per-board image with reset to the original default
- **Workspace wallpaper + colour** — global backdrop with per-screen scopes (boards / other screens), custom workspace accent
- **Image attachments, upgraded** — drag-and-drop, paste from clipboard, file picker, gallery preview with right-click actions
- **Markdown + LaTeX in cards** — write `**markdown**` and `$E = mc^2$`, rendered with KaTeX
- **Avatars that work locally** — MinIO S3-compatible storage bundle, no cloud bucket needed
- **Kanlibre desktop app** — lightweight Tauri wrapper (`apps/desktop`), auto-starting backend services

### Paid features, unblocked for free

No Stripe keys, no subscriptions, no seat limits — enforced by running outside `cloud` mode:

- Unlimited members and workspaces
- Invite links
- Calendar view
- Custom board/workspace URLs
- MCP server access
- No per-seat billing code paths

## Run it (macOS)

Prerequisites: Homebrew, Node 24+, pnpm 9.

```bash
git clone <your-kanlibre-url>.git kanlibre && cd kanlibre
brew install postgresql@15 minio
brew services start postgresql@15 minio
pnpm install
cp .env.example .env  # then fill POSTGRES_URL, BETTER_AUTH_SECRET, MinIO S3 vars
pnpm db:migrate
pnpm dev              # web on :3000, api on :4000
```

Desktop app + always-on services: see [apps/desktop/README.md](./apps/desktop/README.md).

To publish your own copy: `gh repo create kanlibre --public --source=. --push`.

## Screenshot

<img width="1507" alt="hero-dark" src="https://github.com/user-attachments/assets/8490104a-cd5d-49de-afc2-152fd8a93119" />

## Made With

- [Next.js](https://nextjs.org/?ref=kan.bn)
- [NestJS](https://nestjs.com/?ref=kan.bn)
- [Better Auth](https://better-auth.com/?ref=kan.bn)
- [Tailwind CSS](https://tailwindcss.com/?ref=kan.bn)
- [Drizzle ORM](https://orm.drizzle.team/?ref=kan.bn)
- [React Email](https://react.email/?ref=kan.bn)

## Self Hosting

### One-click Deployments

The easiest way to deploy Kan is through Railway. We've partnered with Railway to maintain an official template that supports the development of the project.

<a href="https://railway.com/deploy/kan?referralCode=bZPsr2&utm_medium=integration&utm_source=template&utm_campaign=generic">
  <img src="https://railway.app/button.svg" alt="Deploy on Railway" height="40" />
</a>

You can also run Kan as a managed pod on PikaPods.

<a href="https://www.pikapods.com/pods?run=kan">
  <img src="https://www.pikapods.com/static/run-button.svg" alt="Run on PikaPods" height="40" />
</a>

### Docker Compose

Alternatively, you can self-host Kan with Docker Compose. This will set up everything for you including your postgres database and automatically run migrations.

1. Create a `.env` file with your environment variables (see [Environment Variables](#environment-variables) section below)

2. Use the [docker-compose.yml](./docker-compose.yml) file provided in the repository, which sets up Postgres, runs migrations, and starts the web service

3. Start the containers in detached mode:

```bash
docker compose up -d
```

The application will be available at http://localhost:3000 (or the port specified in `WEB_PORT`).

**Managing containers:**

- To stop the containers: `docker compose down`
- To view logs: `docker compose logs -f`
- To restart the containers: `docker compose restart`
- To rebuild after code changes: `docker compose up -d --build`

To run the web app and API as separate containers, see [Separate containers](https://docs.kan.bn/self-hosting/introduction#separate-containers).

## Local Development

1. Clone the repository (or fork)

```bash
git clone https://github.com/kanbn/kan.git
```

2. Install dependencies

```bash
pnpm install
```

3. Copy `.env.example` to `.env` and configure your environment variables
4. Migrate database

```bash
pnpm db:migrate
```

5. Start the development server

```bash
pnpm dev
```

## Environment Variables

At minimum, you'll need:

| Variable               | Description                   | Example                                  |
| ----------------------- | ------------------------------ | ----------------------------------------- |
| `POSTGRES_URL`          | PostgreSQL connection URL      | `postgres://user:pass@localhost:5432/db`  |
| `NEXT_PUBLIC_BASE_URL`  | Base URL of your installation  | `http://localhost:3000`                   |
| `BETTER_AUTH_SECRET`    | Auth encryption secret         | Random 32+ char string                    |

Optional integrations (email/SMTP, OAuth and OIDC login, S3-compatible file storage, Trello import, rate limiting, white labelling, and more) are configured through additional variables. See [.env.example](./.env.example) for the complete list.

## MCP Server

Kan ships with a [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server that lets any MCP-compatible AI client (Claude Desktop, Codex, Cursor, GitHub Copilot, and others) read and control your Kan instance using natural language.

Run it with `npx`, no clone or global install required:

```bash
npx -y @kan.bn/mcp
```

Configure it with two environment variables: `KAN_BASE_URL` (your Kan instance) and `KAN_API_TOKEN` (from **Settings → API Keys**). Then point your client's MCP config at the `npx -y @kan.bn/mcp` command.

See the [MCP Server docs](https://docs.kan.bn/mcp) for per-client config (Claude Desktop, Codex, and others), example prompts, the full tool reference, and troubleshooting.

## Contributing

We welcome contributions! Please read our [contribution guidelines](CONTRIBUTING.md) before submitting a pull request.

## Contributors

<a href="https://github.com/kanbn/kan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=kanbn/kan" />
</a>

## Sponsors

[<img height="100" alt="image" src="https://github.com/user-attachments/assets/e331c71f-ac86-46a6-bceb-ce276de094b0" />](https://www.testmuai.com)

Proudly sponsored by [TestMu AI (formerly LambdaTest)](https://www.testmuai.com) - an AI-native testing cloud platform built for modern engineering teams. Covering everything from autonomous test creation and fast execution to testing AI agents like chatbots and voice assistants. If you're serious about testing, go check them out.

## License

Kan is licensed under the [AGPLv3 license](LICENSE).

## Contact

For support or to get in touch, please email [henry@kan.bn](mailto:henry@kan.bn) or start a [GitHub Discussion](https://github.com/kanbn/kan/discussions).
