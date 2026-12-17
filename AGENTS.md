<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
- Light/dark theme tokens: light lives on `:root`, dark on `:root.dark` in src/styles.css — equal-specificity `.dark` would be overridden by the later `:root` block.
- Book lookup runs in the browser against keyless, CORS-enabled catalogues (Google Books, Open Library, Apple Books) in parallel, each allowed to fail; why: no backend or API keys needed for the local-first prototype.
- App pages live under src/routes/_authenticated (client-only gate via supabase.auth.getUser, redirect to /auth); why: only signed-in users may use the app and the session lives in browser storage.
- Each account's whole AppData document is one jsonb row in public.user_data (RLS own row); store.ts caches it per user in localStorage, pushes debounced, pulls on focus; why: simple multi-device sync with last-write-wins.
- Personal Progress stores immutable reward/penalty events with materialized XP and percent values in progress.ts; why: settings edits and level-cost changes must never rewrite history, and source IDs prevent duplicate rewards.

- Strava provider credentials are encrypted and accessed only by authenticated server functions via the server-only connection table; why: provider tokens must never reach browser storage or responses.
