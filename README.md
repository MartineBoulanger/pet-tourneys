# Pet Masters League

Pet Masters League (PML) is a community site for competitive World of Warcraft pet battles. Players can follow a league from the schedule to the final standings, explore which pets saw play, and analyze their own PvP battles.

## Explore the site

| Page | What you can do |
| --- | --- |
| `/leagues` | Choose a league to see rankings, individual matches, battle statistics, and pet usage. |
| `/analyze-tool` | Enter your character name and paste battle logs and the pet usage summary from the **PetMastersLeagueLogs** addon. The analyzer expects this addon's format. |
| `/rematch-import-tool` | Select `Rematch.lua` and `tdBattlePetScript.lua` to generate team import strings for PetMatch or a backup. Both files are processed locally in your browser. |
| `/pets` | Browse the pet catalog and open individual pet profiles. |
| `/guides`, `/pet-reviews`, `/articles` | Read community guides, pet reviews, and articles. |

League organizers with admin access can upload match logs, manage leagues and players, and publish schedules, announcements, and guides from `/admin-panel`.

## Local development

The app uses the Next.js 16 App Router, React 19, TypeScript, and Tailwind CSS 4. You'll need Node.js 20.9 or later, pnpm, and access to a configured Supabase project.

### 1. Install dependencies

```sh
pnpm install
```

### 2. Configure Supabase

Use a development project with the PML schemas, database functions, and access policies already in place. The repository includes [generated TypeScript types](src/types) for the `api`, `pets`, and `cms` schemas but no database migrations. If you're joining the project, ask a maintainer for access to the development database.

For Discord sign-in, enable the Discord provider in Supabase Auth and add `http://localhost:3000/auth/callback` to the allowed redirect URLs.

### 3. Set environment variables

Create a git-ignored `.env` file in the repository root. Replace the placeholders with your development credentials. The server and browser clients use separate variable names for the same Supabase URL and anonymous key.

```dotenv
BASE_URL=http://localhost:3000

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Cloudinary image management
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret

# Blizzard API access for pet data
BLIZZARD_CLIENT_ID=your-client-id
BLIZZARD_CLIENT_SECRET=your-client-secret
```

Values prefixed with `NEXT_PUBLIC_` are visible in the browser. Never put a Supabase service role key or an API secret in these variables.

### 4. Start the app

```sh
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Visit [/leagues](http://localhost:3000/leagues) to check that the app can load league data from Supabase.

## Development commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the development server with Turbopack. |
| `pnpm exec eslint .` | Lint the project with ESLint. |
| `pnpm exec tsc --noEmit` | Check TypeScript types without emitting files. |
| `pnpm build` | Build the production app. |
| `pnpm start` | Serve the production build locally. |
| `pnpm build:memory` | Run a production build with memory diagnostics. |

### Refresh database types

After a schema change, run the matching command with an authenticated Supabase CLI session. Each command overwrites its generated file in [src/types](src/types).

**Check the project ID first.** These scripts use the project ID in [package.json](package.json), independent of the Supabase URL in `.env`.

```sh
pnpm gen-types:api
pnpm gen-types:pets
pnpm gen-types:cms
```

## Code layout

- [src/app/(web)](src/app/%28web%29) contains public pages and player tools.
- [src/app/(prot)](src/app/%28prot%29) contains the admin panel, login, and authentication callbacks.
- [src/components](src/components) contains feature components and shared UI.
- [src/actions/supabase](src/actions/supabase) groups database operations by schema.
- [src/lib](src/lib) contains service clients, battle log data, and navigation definitions.
