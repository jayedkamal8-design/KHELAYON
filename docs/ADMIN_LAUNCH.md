# Admin & launch promotion — operator runbook

## One-time setup (TEST first, then production)

1. Run migration `20261221000000_admin_subscriptions_promo.sql` in the Supabase SQL editor.
2. Grant yourself Super Admin (SQL editor — this is the ONLY way; the app cannot do it):
   ```sql
   select public.grant_platform_admin('you@example.com');
   ```
3. Open `/admin` while signed in with that account.

## Activating the 30-day launch promotion

Everything happens in **/admin → Pricing & plans → promotion panel**:

- Set **Starts** to the launch moment (the app fills in now + 30 days when you tick *Promotion active*).
- Save. Every account — existing and new — shows Premium until the shared end timestamp (server time).
- **+ 7 days / + 30 days** extend the window; **Paused** puts premium on hold; **End now** stops it.
- When the window passes, everyone returns to their own plan automatically. No charges, no data loss.

## Notes

- Plans, prices, limits and feature flags are database rows — edit them in the admin UI (changes are validated and logged with before/after).
- Payment gateway integration is intentionally NOT included; Premium is admin/promo-granted only.
- Tournament deletion (Settings → Danger zone) is refused when payment records exist — archive instead. Financial records are preserved; every deletion writes an audit note with the counts.
