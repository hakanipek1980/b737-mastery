# B737 Mastery — 737-800 (NG) & 737 MAX Adaptive Training Dojo

Adaptive English flashcard & quiz PWA for Boeing 737 maintenance technicians, guided by Master Yoda.

## Architecture
- **Static PWA Shell (`app/`):** Zero-build vanilla HTML/CSS/ES modules, mobile/tablet/desktop responsive, installable PWA (`manifest.json` + `sw.js`).
- **Shared Auth & Isolated DB:** Uses the existing `737 SWPM` Supabase project (`aignbcbnbjqfhwemudsz`) so all registered SWPM technicians sign in with their existing credentials. All Mastery data lives in isolated `mastery_*` tables with strict Row-Level Security (`anon` completely revoked).
- **Content Protection:** No Boeing-derived question banks are committed to Git. Verified cards live in `public.mastery_cards` behind Supabase RLS and are imported via the Instructor Hub.

## Live App (GitHub Pages / PWA)
- **URL:** https://hakanipek1980.github.io/b737-mastery/
- Deployed automatically from `app/` via GitHub Actions on push to `main`.
- Sign in with your `737 SWPM` credentials; assigned instructor accounts automatically unlock the **Instructor Hub**.

## Local Preview
```bash
cd /Users/hakanipek/projeler/b737-mastery/app
python3 -m http.server 8090
```
Then open `http://localhost:8090` and sign in with your `737 SWPM` account.
