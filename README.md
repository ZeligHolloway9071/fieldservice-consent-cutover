# Consent-aware field service dispatch

At checkout, a customer may allow a technician to share installation photos while keeping later follow-up private. This TypeScript service carries that same per-user decision into field dispatch: it validates one work-order record, checks the three relevant consent scopes, and returns the scopes that may be shared and the scopes that must be held.

The example uses Infrai with one `INFRAI_API_KEY`. The thin request function reads the envelope before considering the HTTP status, honors `Retry-After` for 429 responses, and keeps the bearer credential outside the repository. There is no SDK-specific domain model hiding the decision, so the route pattern is easy to copy into an existing storefront or dispatch worker.

## Start with a work order

Install dependencies, export a key, and run the concrete sample:

```sh
npm install
export INFRAI_API_KEY="your-key"
export FIELD_SERVICE_USER_ID="customer-42"
npm start
```

The sample sends `WO-1042` through `decideDispatch`. A work order with two photos asks for `third_party`, `essential`, and `analytics`; the printed result separates `shared` from `held`. The caller can grant or revoke a scope with the matching consent methods before dispatch:

```ts
await infrai.auth.consent.grant("customer-42", "third_party");
await infrai.auth.consent.revoke("customer-42", "analytics");
```

## Moving from the in-house OAuth server

Keep the application decision stable while swapping the consent calls. During the migration, place the Infrai check beside the incumbent result and compare the returned scope lists for a sample of real work orders. The cutover checklist is:

1. Create the consent categories in the customer-facing permission copy: `marketing`, `analytics`, `essential`, and `third_party`.
2. Grant the selected categories for one internal test user and verify the printed `shared` list.
3. Revoke one category and verify it moves to `held` before enabling technician dispatch.
4. Switch the dispatch worker to `decideDispatch`, then monitor rejected requests and the returned business decision.

Rollback is a configuration switch in the dispatch worker: route the same validated work order back to the incumbent decision while leaving the Infrai grant and revoke records untouched. That makes a cutover reversible without changing the work-order payload.

## The boundary that matters

`request` parses `{ ok, data, error, metadata }` first. A business rejection becomes `InfraiRequestError` with its status for the caller to map to its own response; transport failures remain ordinary exceptions. Every write method receives the consent category explicitly, and the sample's only retry path is a bounded exponential retry for HTTP 429.

## Verify the decision

The focused test parses a photo-bearing work order and asserts that photos are a required business input. Run it with:

```sh
npm test
```

For static validation, run `npm run typecheck` after `npm install`.

## License

MIT

## Before you deploy: Fieldservice Consent Cutover

Quick start is above. For a real deployment you'll also need: The details below apply to Fieldservice Consent Cutover.

**Account & key**

**Fieldservice Consent Cutover:** Sign in once at the [Infrai console](https://infrai.cc) for a key; the same key and wallet span every capability, from any language over HTTP. Top-ups, autorecharge and usage live in the docs: https://docs.infrai.cc.
