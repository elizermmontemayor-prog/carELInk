# carELInk independent deployment

This React website runs on GitHub Pages and calls a Supabase Edge Function. The existing root app remains the Sites version and is not changed by this deployment.

## Required account configuration

1. Create/select a Supabase project.
2. Apply the schema in `supabase/migrations/` to that project and deploy the `care` function from `supabase/functions/care/index.ts`. The function must have platform JWT verification disabled because it accepts patient submissions anonymously; it implements its own manager session checks.
3. Set these **Supabase Edge Function secrets**:
   - `MANAGER_PASSWORD`: the manager password. Never put it in source or a GitHub variable.
   - `ALLOWED_ORIGINS`: `https://elizermmontemayor-prog.github.io` (origins do not include `/carELInk/`). Add a custom domain here if you later use one.
   Supabase supplies server database credentials to the Edge Function. Never copy a service/secret key into the frontend.
4. On GitHub, open repository **Settings → Secrets and variables → Actions → Variables**. Set `VITE_CARE_API_URL` to the project's `https://PROJECT_REF.supabase.co/functions/v1/care` endpoint.
5. In **Settings → Pages**, select **GitHub Actions** as the deployment source. Private repositories require a GitHub plan that supports private-repository Pages. Do not make the source repository public merely to bypass that requirement.
6. Push these files to `main`, then run **Actions → Deploy carELInk website → Run workflow** if necessary.
7. After a successful workflow, the website should be at `https://elizermmontemayor-prog.github.io/carELInk/`. Confirm the actual URL in the workflow.

## Local preview

From `independent/`, install dependencies with the pinned pnpm version. Set `VITE_CARE_API_URL` in an ignored `.env.local` file, then run `pnpm dev`. Add the exact local origin to `ALLOWED_ORIGINS` for development, removing it afterward.

## Data and access

Patient records live only in Supabase. RLS is enabled and public database table access is revoked. Only the Edge Function's server credentials can read/write the app tables. Manager tokens are kept in browser memory and expire after eight hours; reloading requires signing in again. Logout revokes the server session. Deleting a Medical Representative sets their requests to unassigned through a foreign key.

This creates an **empty independent database**. Existing records in Sites/D1 are not transferred automatically. Keep the original site active until any needed migration and end-to-end checks are complete. Do not put patient records or exports into GitHub.
