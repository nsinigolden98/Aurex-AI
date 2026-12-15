# Aurex AI backend integration patch

This patch connects the Economic Calendar and Trading Journal pages to the documented Aurex AI backend API. It does not add endpoints or fields that are absent from the supplied OpenAPI document.

## Updated files

- `src/pages/workspace/CalendarPage.tsx`
  - Reads `GET /api/v1/analysis/economic-calendar/` through the shared API client.
  - Uses only the documented `from`, `to`, `country`, `event`, and `impact` query parameters.
  - Displays provider-supplied release time, country, event, impact, actual, estimate, previous value, and unit.
  - Includes loading, empty, refresh, and backend-error states.
  - Leaves the timestamp in the provider's supplied timezone/string because the OpenAPI contract does not specify a timezone conversion rule.

- `src/pages/workspace/JournalPage.tsx`
  - Reads `GET /api/v1/analysis/trading-journal/` with documented pagination.
  - Creates entries using only `instrument`, `outcome`, `amount`, `currency`, and `note` from the documented request schema.
  - Deletes entries using `DELETE /api/v1/analysis/trading-journal/{id}/`.
  - Handles loading, empty, errors, create/delete feedback, and pagination.

- `src/types/index.ts`
  - Adds TypeScript types matching the OpenAPI calendar and trading-journal response schemas.

- `src/context/TradingContext.tsx` and `src/data/initialData.ts`
  - Remove the journal's browser-local demo state and sample entries. Other demo workspace modules are unchanged.

## Existing integrations left unchanged

Notifications, Support, and the existing authentication/profile flow already call documented backend endpoints in the supplied project. They were audited and are not rewritten in this patch.

## Intentionally not connected

The supplied OpenAPI document does not expose customer-facing endpoints for live market quotes, signal generation, strategy management, price alerts, risk settings, MT5, automation, or backtesting. Those demo modules remain untouched. The `/signals` calls in `src/services/trading.service.ts` are not part of the supplied OpenAPI contract and are not used to invent a backend integration here.

## Deployment configuration

The frontend should keep `VITE_API_BASE` pointed at the backend API origin, not the frontend website origin. The deployed backend must allow the frontend origin `https://aurexai.win` (and `https://www.aurexai.win` if that hostname is used) for credentialed CORS requests.
