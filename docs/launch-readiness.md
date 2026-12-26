# Production Launch Readiness

This document is the small pre-launch control sheet for 紙屬英文.

It is intentionally not a feature backlog. Launch work should remove real production blockers, prove the customer lifecycle, and avoid last-minute product expansion.

## Current release gate

### NewebPay cutover

B1 uses hosted NewebPay forms. The details and operator recovery steps are in [NewebPay operations](newebpay-operations.md). Keep general sales closed until payment tests are verified. Never publish the new catalog with the legacy checkout.

- [ ] Reconcile open transactions and entitlements with the legacy merchant dashboard and database. Stop legacy sales, drain pending payments and retain capacity cleanup until settled.
- [ ] Confirm merchant terms for the service and prepaid annual plan, receipts, operator disclosure, review period, downloadable contract and early termination handling.
- [ ] Set only the three server secrets listed in .env.example for the live merchant. Run node scripts/check-newebpay.mjs with the path to the primary checkout's .env to check local encryption without submitting a payment.
- [ ] Verify the server-owned callback URLs and provider configuration. Deploy authenticated checkout, verified notifications, reconciliation, termination and refund handlers before enabling purchase controls.
- [ ] Reconcile the database migration order with main. Test one child at capacity, two siblings, replay, expiry, late success and duplicate refund handling. Verify the published pricing across web, email and LINE.
- [ ] Confirm both policies' publication dates and versions at launch. Record order-specific consent after review and final confirmation.
- [ ] Supabase Auth production Site URL / redirect allow list points to `https://paperbond.jjmowlab.com`.
- [ ] Hosted Auth email templates and production SMTP are verified with real delivered emails.
- [ ] Old test-only Storage objects are cleaned through the Supabase Storage API / Dashboard, not by deleting `storage.objects` through SQL.

Never record API keys, webhook secrets, SMTP passwords, or other credentials in this document or Git.

## Golden Customer Test

Run this with a brand-new parent email and a brand-new child. Do not reuse load-test or historical test accounts.

The test should behave exactly like a real customer journey:

1. [ ] Open `https://paperbond.jjmowlab.com` as an unfamiliar visitor.
2. [ ] Authentication email arrives and the production-domain login/redirect succeeds.
3. [ ] Legal acceptance is recorded through the normal UI.
4. [ ] Create one child through normal onboarding.
5. [ ] Confirm the child begins with the correct independent subscription / entitlement state.
6. [ ] Start the intended monthly or annual NewebPay checkout.
7. [ ] Checkout completes and NewebPay creates the expected subscription lifecycle.
8. [ ] Production webhook signature verification succeeds.
9. [ ] Exactly one local subscription state is reconciled for that child.
10. [ ] Monthly payment is NT$299 for exactly three installments. Annual payment is NT$2,190 once. Neither extends automatically.
11. [ ] A checkout reservation counts only once. Resolve the provider state before releasing the seat.
12. [ ] An older policy version cannot authorize a new contract.
13. [ ] The child receives generation entitlement without manual SQL or admin state repair.
14. [ ] Week 1 generation job exists through the normal product flow.
15. [ ] Scheduled authoring claims/submits the job normally.
14. [ ] Deterministic Finisher completes Student + Parent PDFs.
15. [ ] Material becomes visible only when its release rules permit it.
16. [ ] The owning parent can download both private PDFs from the dashboard.
17. [ ] A different authenticated parent cannot access the child, subscription, material, or PDF.
18. [ ] Parent feedback can be submitted through the normal UI.
19. [ ] Week 2 is scheduled normally and its generation context contains the relevant Week 1 history + feedback.
20. [ ] Week 2 output visibly responds to relevant feedback/state without mutating Week 1.

No step may require knowledge of internal database tables or manual operator repair for the happy path.

## Live payment smoke testing

Local checks do not submit forms. For an authorized live payment verify the hosted page, device-specific wallet availability, payment notification, renewal limit, termination and reconciliation. Check the merchant dashboard and the owning child's state independently.

## Go / No-Go

### Soft promotion gate

Small-budget promotion may begin when all of the following are true:

- NewebPay configuration gates above are complete.
- Golden Customer Test passes through Week 1 delivery and private download.
- There are zero known P0 failures in authentication, checkout, webhook reconciliation, entitlement, ownership/RLS, generation, or delivery.
- The production site can be used without operator explanation.

Start with a small real-parent cohort. Do not jump directly to large traffic.

### Scale promotion gate

Increase promotion only after real users also prove the feedback loop:

- multiple real children complete Week 1;
- real parents successfully submit feedback;
- at least one real child reaches Week 2 normally;
- Week 2 visibly reflects relevant state/feedback;
- no repeated payment, entitlement, ownership, or delivery failures emerge.

## Scope freeze before launch

Unless a new P0/P1 is discovered, do not delay launch for:

- additional curriculum tuning based on one example;
- new engagement features;
- large admin expansions;
- marketing experiments that can be prepared separately;
- convenience features that are not required for the Golden Customer Test.

New ideas may be recorded separately and implemented after the launch-critical path is green.
