# Atpeek — Services Marketplace App

React Native / Expo application for the Atpeek Services marketplace.

## Current launch scope

Atpeek is currently onboarding **service providers only**.

The active flow is:

Customer → Service Request → Nearby Eligible Providers → Quotes → Accept Quote → Booking → Service Completion → Business Given → Review

The Goods marketplace remains visible only as a **locked Coming Soon** experience. Goods ordering, cart and checkout are not part of the active launch workflow.

## Backend

The production backend is Supabase:

- Supabase Auth — customer phone OTP and provider authentication
- Supabase PostgreSQL — marketplace data and business records
- Supabase Storage — private service-request photos
- PostgreSQL RPCs — authorization-sensitive and atomic marketplace operations
- Supabase Realtime — live request, quote, booking and notification refreshes

Firebase is not part of the active application architecture. The old Firebase Cloud Functions/rules/seed implementation has been removed from the app package because it was legacy Goods-era infrastructure.

## Important business rule

Actual service payments are between the **customer and service provider**.

When a customer accepts a quote and the provider legitimately marks the booking completed:

`Business Given = Accepted Quote Amount`

Business Given is a marketplace metric for the provider and is **not automatically Atpeek revenue**.

## Services security model

Critical operations are performed by authenticated PostgreSQL functions:

- `complete_service_provider_setup`
- `add_service_listing`
- `update_service_listing`
- `delete_service_listing`
- `send_service_quote`
- `respond_to_service_quote`
- `update_service_booking_status`
- `cancel_service_booking`
- `submit_service_review`
- `get_provider_business_summary`

The mobile client does not supply trusted ownership or final business amounts for these operations.

## Location model

The active Services matching radius is **2 km**.

Provider discovery and provider request matching use server-side distance checks. Providers do not receive the customer's exact address through the initial nearby-request feed.

The app requests foreground location only for the current Services matching workflow.

## Database migration

The production Supabase project must have:

`supabase/migrations/001_services_security_and_business.sql`

applied before using the hardened quote/booking/business flows.

The migration creates/updates the Services marketplace booking and business ledger, indexes, RPCs, RLS policies and private request-photo storage policies.

## Environment / configuration

The Supabase public URL and publishable/anon key are centralized in:

`src/supabase/config.js`

Optional Expo public environment variables are supported through `.env`/`.env.local` using `.env.example` as the template. Never place a Supabase service-role key or other server secret in the mobile application.

## Install and run

```bash
npm install
npx expo start
```

Android development:

```bash
npm run android
```

EAS APK preview:

```bash
npm run build:android
```

## Production checklist

1. Apply the Supabase migration.
2. Confirm RLS and storage policies in the production project.
3. Configure Supabase Phone Auth SMS provider for customer OTP.
4. Configure production push notifications if push delivery is enabled.
5. Verify provider onboarding creates the correct Supabase Auth UID and merchant row.
6. Run the two-device customer/provider service lifecycle test.
7. Run authorization/IDOR tests using separate customer and provider accounts.
8. Run duplicate/race-condition tests for quote acceptance and service completion.
9. Build the Android release and test the release artifact on a physical device.

## Known deployment dependency

The application code can enforce the intended logic, but production behavior still depends on the Supabase migration being applied to the actual project and the required Supabase Auth/storage/realtime settings being enabled there.
