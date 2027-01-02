# 紙屬英文 Product & Technical Specification

> Working name: **紙屬英文**
> Status: MVP product contract
> Primary market: Taiwan
> Primary customer: Parents of junior-high students
> Primary learner: Junior-high students, with optional entry from Grade 6 before junior high
> Long-term academic target: Taiwan junior-high English and CAP / 國中教育會考 capability
> Standard prices: **NT$299 × 3 months** or **NT$2,190 once per year**, per child

---

# 1. Purpose of This Document

This file is the canonical product and technical specification for 紙屬英文.

All coding agents, contributors, product changes, schema changes, curriculum changes, generation changes, and frontend decisions must treat this document as the primary contract.

Supporting documents may elaborate on individual areas, but they must not silently override this specification.

When implementation details conflict with this file:

> **SPEC.md wins unless the product decision is explicitly changed.**

This document intentionally includes both:

* product requirements;
* system architecture;
* learning philosophy;
* curriculum principles;
* business rules;
* operational rules;
* marketing requirements.

The goal is to prevent future agents from reducing 紙屬英文 into a generic AI worksheet generator.

---

# 2. Product Vision

紙屬英文 is a personalized weekly English learning subscription for Taiwanese junior-high students.

Every week, each child receives a printable English learning package that is generated specifically for that child based on:

* current English ability;
* school progress;
* textbook version;
* vocabulary history;
* grammar history;
* reading performance;
* recent mistakes;
* previous material history;
* parent feedback;
* current interests;
* recent changes in interests;
* available weekly study time.

The fundamental product loop is:

```text
Understand the child
↓
Generate this week's personalized material
↓
Child reads and answers online, or uses a blank printed worksheet
↓
Whole-packet submission reveals answers; unanswered is distinct from incorrect
↓
Parent optionally adds observations and explicitly requests the next packet
↓
Learning memory updates
↓
Next week's material changes
↺
```

The system should become increasingly useful as learning history accumulates.

---

# 3. Core Promise

The central promise is:

> **每週一份，只屬於你孩子的英文教材。**

Supporting concept:

> **線上閱讀與作答，依真實表現調整，也可列印。**

The product is not primarily:

* an AI chatbot;
* an online course;
* a question bank;
* a static workbook;
* a tutoring marketplace;
* a gamified education app.

The product should feel like:

> **a personal workbook that keeps rewriting itself as the child grows.**

---

# 4. Why the Product Exists

Traditional workbooks are designed for thousands of students at once.

Generic AI can generate questions, but normally requires a parent to repeatedly:

* explain the child;
* write prompts;
* remember previous mistakes;
* control difficulty;
* track school progress;
* check repeated vocabulary;
* check repeated article themes;
* generate printable material;
* maintain continuity.

紙屬英文 turns that recurring work into a system.

The parent should not need to become:

> a prompt engineer for their child's English education.

The service handles the continuity.

---

# 5. Primary Target Market

Initial market:

* Taiwan;
* junior-high English;
* Grade 7 to Grade 9;
* optionally Grade 6 students preparing to enter junior high.

The product should not artificially restrict content by grade label.

A Grade 7 student with stronger English should receive harder material than a weaker Grade 8 student when appropriate.

Difficulty is determined primarily by:

* actual demonstrated level;
* history;
* mistakes;
* feedback;
* curriculum progress.

---

# 6. Academic Destination

The long-term academic destination is:

> **Taiwan junior-high English proficiency aligned with CAP expectations.**

CAP alignment is not interpreted as:

> every worksheet must look like a full CAP mock exam.

Instead, the system progressively develops:

* vocabulary;
* grammar;
* natural-context language understanding;
* reading comprehension;
* detail identification;
* inference;
* main-idea recognition;
* contextual vocabulary guessing;
* mistake analysis;
* independent learning ability.

The product does not promise specific CAP scores.

---

# 7. Product Positioning

Avoid positioning primarily as:

> AI Worksheet Generator

Avoid positioning primarily as:

> AI Tutor

Preferred public positioning:

> **每週一份，只屬於你孩子的英文教材。**

Secondary messages:

> 根據孩子的程度、學校進度、興趣與上週表現，每週重新調整。

> AI 在幕後，孩子自行閱讀與作答；網頁是主要介面，紙筆列印完整保留。

> 不只是給答案，更讓孩子逐漸學會怎麼自己學。

---

# 8. Web-Primary Interactive Learning with Printable Paper Preserved

The web interface is the child's primary reading and interactive answering surface, while paper remains fully preserved as a printable option.

Digital systems perform tasks where software is strongest:

* interactive reading and comfortable on-screen self-study;
* multi-device autosaved answer drafts;
* accessible vocabulary pronunciation (TTS);
* remembering;
* analyzing;
* adapting;
* generating;
* tracking;
* organizing.

The printed medium remains fully supported for families who prefer physical worksheets:

* home-printable A4 Student and Parent Answer PDFs;
* clear typography legible in grayscale;
* generous writing spaces for handwritten notes and mistakes.

Preferred product philosophy:

> **網頁是學生主要閱讀及作答介面，紙本保留完整可列印。**

The principle is:

> web-primary interactive engagement where convenient and effective, with deterministic printable paper always preserved.

---

# 9. Core Product Advantages

The landing page and marketing system should maintain an extensible set of product pillars.

Initial pillars:

## 9.1 Truly Personalized Every Week

The material is not generated once for an entire semester.

Every week can change based on the latest child state.

## 9.2 Continuous Learning Memory

The system remembers what the child has:

* learned;
* struggled with;
* repeated;
* mastered;
* recently encountered.

## 9.3 Parent Feedback Changes the Next Week

Parent feedback is not merely an analytics survey.

It directly becomes future generation context.

## 9.4 Interactive Web Learning with Paper Preserved

The web is the primary interactive reading and answering surface, with printable paper preserved for physical study.

## 9.5 CAP-Oriented Long-Term Direction

Weekly themes may be fun and personalized, but progression has an academic backbone.

## 9.6 Learn How to Learn With AI

The product teaches students to use AI to understand mistakes rather than outsource thinking.

## 9.7 Self-Study Guidance

The worksheet must teach the child what to do, rather than assuming a tutor is sitting beside them.

---

# 10. Founder-Led Brand

During the first stage, 紙屬英文 should be a founder-led brand.

Do not pretend the product is already a large anonymous education corporation.

Parents are trusting the system to influence what their child studies.

Early trust should come from:

```text
Real founder
+
real background
+
clear teaching philosophy
+
transparent methodology
+
actual sample material
```

The website should contain a section such as:

> **為什麼我做紙屬英文**

or:

> **誰在做這套教材？**

The founder section may communicate relevant and verifiable background such as:

* Taiwan academic experience;
* junior-high CAP performance;
* university / graduate-school background;
* tutoring experience;
* software engineering experience;
* AI / data background;
* systems and products previously built;
* motivation for creating 紙屬英文.

Founder credentials should be connected to product philosophy rather than displayed as random status symbols.

---

# 11. Founder Profile

The website should support:

```text
/about
```

The founder page may link to the founder's existing personal website or portfolio.

Public teacher navigation and landing-page teacher links must open the founder's tutoring page directly at `https://egger-meow.github.io/tutor-page/` in a new tab. Keep `/about` available for existing links; do not make it an intermediate step for teacher navigation.

The landing page should provide enough information to establish trust without becoming a full résumé.

Any claim displayed publicly must be accurate and verifiable.

---

# 12. Public Landing Page Is the Main Entry Page

For MVP, do not create a disconnected corporate marketing website and separate login product.

The root page should serve both purposes:

```text
Public marketing page
↓
Explain why the product matters
↓
Show how personalization works
↓
Explain online reading and answering with optional blank printing
↓
Explain AI-learning method
↓
Show pricing / capacity
↓
CTA
↓
Start child profile onboarding
↓
Email authentication / account binding
```

The product experience begins before authentication. For a first-time free-Week-1 visitor, the child-learning questionnaire begins on the public landing surface before Email authentication. Existing parents retain a direct-login path.

---

# 13. Landing Page Objective

Before the parent signs up, the page should answer:

1. What does my child receive?
2. How is it different from a normal workbook?
3. How is it different from asking ChatGPT myself?
4. Why does the material change each week?
5. Why is it printed?
6. What does the parent need to do?
7. What role does AI play?
8. How much does it cost?
9. Can I try it?
10. Is enrollment currently open?
11. Who created the system?

---

# 14. Recommended Landing Page Structure

Recommended order:

```text
Hero
↓
Core promise
↓
How personalization works
↓
Before / after feedback example
↓
What the child receives
↓
Online learning and optional paper
↓
Learning with AI
↓
How parents participate
↓
CAP direction
↓
Founder story
↓
Fixed-term plans
↓
Current capacity
↓
FAQ
↓
Onboarding / Login CTA
```

The exact visual layout may change.

The information hierarchy should remain.

---

# 15. Hero Concept

Recommended concept:

```text
每週一份，只屬於你孩子的英文教材。

根據程度、學校進度、興趣，
以及上週真的學得怎麼樣，
每週重新調整。

直接在網頁閱讀、朗讀與作答。
喜歡紙筆，也能下載空白教材列印。

[免費產生第一週]
```

Possible supporting bullets:

```text
✓ 對齊國中英文與會考能力
✓ 每週依實際回饋調整
✓ 可列印學生教材
✓ 家長另有完整答案
✓ 線上作答與空白列印 + 正確 AI 使用習慣
```

---

# 16. Personalization Must Be Visible

Personalization must not only exist inside the backend.

Parents must be able to see how it changed the material.

Example marketing demonstration:

```text
上週狀況

閱讀：太簡單
文法：do / does 常錯
學校：開始現在進行式
最近興趣：NBA

↓

下一週

閱讀難度 ↑
do / does 再安排 spaced review
加入現在進行式
文章情境改用 NBA
```

A similar summary may appear in the parent dashboard or Parent Answer PDF.

If the system is personalized but looks generic, users will not perceive the value.

---

# 17. User Model

There are three conceptual roles.

## 17.1 Parent

The authenticated paying user.

## 17.2 Child

The learner.

The child does not require a separate login in MVP.

## 17.3 Admin / Operator

Manages operational issues and generation failures.

The admin interface may initially rely on Supabase Dashboard and internal tools.

---

# 18. Parent Account Model

One authenticated parent can manage multiple children.

Example:

```text
Parent account
├── Child A
├── Child B
└── Child C
```

The account belongs to the parent.

The educational product belongs to each child.

---

# 19. Child Independence

Every child must have independent:

* profile;
* preferences;
* learning history;
* vocabulary history;
* grammar history;
* reading level;
* weekly summaries;
* feedback;
* materials;
* generation schedule;
* generation jobs;
* subscription;
* pricing status;
* payment history.

Sibling data must never become mixed merely because they share a parent.

---

# 20. Billing Unit

Billing is per child. Each child can have one open order. A monthly plan costs NT$299 per installment for three months (NT$897 total). An annual plan costs NT$2,190 once for twelve service months.

---

# 21. Subscription Independence

Every subscribed child should have an independent payment subscription.

This allows:

* different start dates;
* separate cancellation;
* separate payment state;
* separate future plans;
* separate promotions.

Do not use a single subscription with `quantity = number of children` for MVP.

---

# 22. Fixed-Term Plans

With no remaining charges, the parent may explicitly purchase another term within 14 Taipei calendar days of expiry. Monthly credit-card payments stop after three installments. The first is due immediately except for advance monthly renewals, charged on the prior expiry date. Annual checkout is one payment. Neither agreement renews automatically. Present the payment schedule, total, cancellation and refund rules for explicit confirmation. Each service month permits up to four packets. Twelve months of monthly pricing cost NT$3,588, so annual payment saves NT$1,398 (about 39%).

---

# 23. Price Versions

Publish an immutable catalog version with the associated terms. Both the server and database reject stale plan selections. Increasing prices requires a new version for future orders. Never reprice a previous agreement.

---

# 24. First-Packet Free Trial & Personalization

Every child receives one complete personalized canonical packet for free, without a card or automatic subscription. Public copy calls this “第一週免費體驗”. Eligibility is packet-based, not a seven-day clock from registration. Reading, answering, answer review after submission and parent feedback remain available for the owned historical packet.

Requesting the second or any subsequent new packet requires an active, unexpired paid subscription. Internal operator tests retain their existing explicit exemption. No global admission count grants continuing free service. Re-authentication, profile edits or trial period rollover never reset the first packet.

On November 16, 2026 the global Free Pilot is retired permanently. Already published materials remain accessible, and legitimately accepted pending/in-flight jobs are snapshotted by ID and may complete. This protection never authorizes a new follow-up request. Corrective replacements remain deliveries of the same granted packet.

For a new family starting the first-packet trial, the entry flow is:

```text
Landing
↓
First-packet trial CTA (第一週免費體驗・免綁卡)
↓
Complete child learning profile on the public landing surface
↓
Enter parent Email
↓
successful trusted Magic Link dispatch
↓
Service-only first-time activation
↓
Create the canonical child + profile exactly once
↓
Apply capacity / waitlist / first-packet authority and, when eligible, create the explicit Week 1 generation job
↓
Parent may leave the site while Week 1 is prepared
↓
Magic Link authentication / account access
↓
Child management / Dashboard
↓
Read and answer online or download printable PDF
↓
Complete packet (partial or full)
↓
Whole-packet submission (immutable) or historical paper completion
↓
Optional parent feedback
↓
Explicitly request next material (up to 4 per service month)
```

For a genuinely new Email, successful trusted Magic Link dispatch is sufficient to begin first-child provisioning before the parent clicks the Magic Link. Supabase Auth may create or resolve the Auth identity as part of that trusted dispatch, and the service-only activation path may then create the canonical child + profile and reuse the existing child-insert capacity/pilot and explicit initial generation job path. The browser is not trusted to claim that dispatch succeeded.

This pre-auth activation exception applies only when the Email did not exist in Auth before the onboarding request. A pre-existing Auth account receives no pre-auth child mutation. It remains auth-first: after Magic Link authentication, the pending draft may be finalized for a first child or may require explicit additional-child confirmation when the account already has an active child. The anonymous response must not reveal whether the Email already existed.

The parent must never be asked to repeat the child questionnaire after authentication. From the parent's perspective, the child setup is already complete before Email is requested. For a new account, the later Magic Link click provides account access and cleans/binds the already-provisioned handoff; it must not recreate the child, subscription, or generation job.

Because a mobile visitor may fill the form inside an in-app browser and open the Magic Link in another browser, the handoff must not rely only on browser-local storage. The completed draft is held briefly in a private server-side handoff. The URL carries only an opaque token, never child-profile fields or parent Email. The token is hash-protected at rest, the original account-existence classification is preserved across retries, and authenticated finalization requires the matching Email and must be idempotent.

Existing parents may bypass the first-time questionnaire and use the direct Email login path. Direct login never enters the pre-auth child-provisioning path.

The goal is to allow a parent to evaluate:

> the actual personalized product and its weekly adaptive loop.

Not merely screenshots or demo copy.

## Week 1 Delivery Timing & Paid Follow-up Requests

Week 1 content is not authored synchronously inside the onboarding HTTP request. Trusted first-time activation creates the explicit initial generation job immediately when the child is eligible. That job enters the dedicated Week 1 Fast Lane, while Supabase remains the sole authority for job, claim, submission, publication, and progress state.

Week 1 follows this permanent path:

```text
trusted activation
→ explicit Week 1 generation job
→ transactional wake outbox
→ dedicated `chatgpt-week1-fast` author when available
   (normal production author may act only as fallback if it acquires the job first)
→ current production bundle + research + plan + Author/Critic + targeted repair
→ immutable curriculum submission
→ Week 1 Fast Publisher
→ objective integrity validation + deterministic PDF render/inspection
→ private Storage upload + atomic completion
→ immediate release
```

The normal deterministic Finisher must not claim or publish Week 1 submissions. The Week 1 Fast Publisher is the only publication path for a first canonical packet, including a Week 1 package authored by a normal fallback author. This avoids a second semantic/pedagogical gate after Author/Critic while preserving non-bypassable structural, identity, rendering, storage, and atomic-completion integrity.

Therefore:

* the initial generation job is eligible immediately after trusted activation (`scheduled_for` is the activation time);
* the dedicated Week 1 author uses an independent serialized claim boundary and never steals another worker's live lease;
* if the fast author does not acquire the job, a normal production author may remain the fallback, but its Week 1 immutable submission is still routed exclusively to the Fast Publisher;
* the old initial `release_at` scheduling value is an internal fallback/invariant anchor only and must never be rendered as a parent-facing next-day promise;
* parent-facing Week 1 state is the authoritative five-stage projection `received → queued → authoring → publishing → ready`;
* the parent is told that production starts immediately and that the PDFs become available when complete; no fabricated percentage, countdown, `明天`, `隔天`, or fixed completion date is shown;
* successful Fast Publisher completion sets actual Week 1 release to the successful publication time and opens the material immediately;
* For an already submitted online Week 1, confirmed checkout includes an explicit request for Week 2 if still outstanding. First payment activation processes it once, even if the parent closes the page. A failed request retries independently of payment. Later installments do not initiate requests. Otherwise use the normal manual request path. Parent feedback remains optional online;
* second and later new packets require active paid entitlement at request, job insertion and claim; pre-cutover accepted jobs remain entitled by their recorded job IDs;
* parent activity does not grant or restore paid entitlement; first-packet delivery has no registration-based expiry;
* trusted onboarding follows canonical ENROLLMENT-SETTINGS-FIRST lock ordering to prevent concurrency deadlocks with parent activity touches;
* for Week 1, `feedback_cutoff_at` remains an invariant-derived placeholder and is not an actionable parent feedback deadline because no prior material exists;
* a short-lived, hashed, single-purpose progress token may expose only sanitized Week 1 progress before authentication; authenticated parents use owner-scoped progress access;
* dispatch loss must not lose work: private wake/publish outboxes remain retryable and duplicate doorbells are harmless because claims and completion are idempotent and authoritative in Supabase;
* when operational capacity is full, the authoritative waitlist state is shown and the UI must not claim Week 1 is being produced when no generation job exists.

### Golden Week-1 Instant Library (`week1_delivery_mode`)

Week 1 supports two operator-controlled delivery modes in `private_generation.production_operational_settings` (`key = 'week1_delivery_mode'`):

* `'live_api'` (default / fallback): existing Week 1 Fast Lane (`Author/Critic → Week 1 Fast Publisher`).
* `'golden_instant'`: instant materialization from `private_generation.golden_week1_templates` — an **unbounded, continuously expandable pool** of pre-authored, pre-validated, pre-rendered canonical Schema 3.0.0 packets indexed by `(grade ∈ {7, 8, 9}, level_tier ∈ {support, standard, challenge})` with per-template routing metadata (`interest_cluster`, `title`, `topic_tags`, `routing_summary`, `usage_count`). Operators can continuously expand the pool via `worker_upsert_golden_week1_template` whenever surplus authoring tokens are available.

**Two-stage Golden Week-1 routing contract:**

1. When `week1_delivery_mode = 'golden_instant'` and multiple active candidates exist in the child's `(grade, level_tier)` bucket, the Gemini Decisions API (`gemini-decision-2`, `POST /v1beta/decisions`, `type: "choice"`, `$0.10/1M input`, `$0 output`, 2–255 choices per pass) selects the best-fit template `slug` from sanitized, non-PII learner interests/disliked topics and compact candidate criteria, strictly validated against the active `(grade, level_tier)` allow-list.
2. If only 1 active candidate exists (0 LLM calls), or if the classifier API is unconfigured, times out, errors, or returns an ineligible slug, the DB immediately falls back to deterministic `topic_tags` + `interest_cluster` scoring (`match_golden_week1_template`) without failing or delaying onboarding.

If `week1_delivery_mode = 'golden_instant'` has no active matching template (or the child has an active live `generation_test_mode_sessions` override), the system gracefully falls back to `'live_api'` without losing the pending Week 1 job.

Golden Week 1 materialization binds child-specific metadata, atomically creates `materials`, completes the Week 1 `generation_jobs` row with `release_at = now()`, clears the Week 1 wake outbox, records canonical curriculum observations and weekly snapshots for Week 2 continuity, and enforces the exact same free-trial entitlement boundary (Week 2+ requires active paid entitlement and runs on the full 1-to-1 personalized Author/Critic/Finisher pipeline).

Subsequent packets are request-based and have no fixed weekly cadence. Accepted Week 2+ requests begin production immediately and become available when publication completes.

---

# 25. Week 1 as Calibration

MVP does not require a large online placement test.

Initial level is estimated from:

* parent description;
* school grade;
* textbook version;
* school progress;
* known strengths;
* known weaknesses;
* interests;
* Week 1 performance.

Week 1 partly functions as a calibration packet.

After Week 1 feedback, the system should be willing to make a substantial difficulty adjustment.

Under `'golden_instant'` mode, the matched Golden Week-1 packet serves as the immediate, high-reliability calibration packet; deep 1-to-1 interest customization and difficulty adaptation then take effect from Week 2 onward using the recorded Week 1 observations, student submission evidence, and optional parent feedback.

A future short placement assessment may be added later.

It is not an MVP blocker.

---

# 26. Maximum Initial Capacity & Trial Boundary

Operational service capacity remains 100 children. At capacity, new applicants enter the waitlist; the cap is not silently raised. Capacity is independent of trial billing: each child gets only the first canonical packet free, regardless of total admissions or rolling activity counts.

---

# 27. Why the 100-Child Cap and First Trial Exist

The 100-child cap controls operational workload and quality. The first free packet lets families evaluate the complete product without providing payment details. Continued paid usage, sequential personalization, retention, quality and support workload guide expansion. Reaching 100 never changes trial entitlement.

---

# 28. Capacity Counter

The landing page and public interface display authentic system state:

```text
目前服務名額
37 / 100
```

The counter reflects real system state. Never generate random scarcity numbers or artificial countdowns.

---

# 29. Capacity Definition

Capacity is counted by child, not parent. `locked_capacity_count()` counts active real children holding paid subscriptions (trialing, active, past_due or paused), unfinished entitled first-packet jobs or protected pre-cutover jobs, unexpired Beta onboarding reservations, released waitlist reservations and unresolved checkout reservations, deduplicated by child. Internal tests do not occupy public seats. Beta onboarding retains its existing short operational reservation (14 days), independently of the free packet entitlement, which has no time expiry. Completed unpaid trials stop occupying capacity once that reservation ends. Existing customer continuity and checkout reservation safeguards remain unchanged.

---

# 30. Capacity States

Suggested enrollment states:

* `open`
* `nearly_full`
* `waitlist`
* `closed`

When under operational capacity:

> new eligible children may acquire service capacity and start their first-packet trial.

When active occupancy reaches 100:

> new service capacity acquisition is disabled (new profiles enter waitlist).

Existing paid customers, paused customers, and returning canceled customers are never rejected solely because occupancy is >= capacity. Revenue and customer continuity take priority over a hard ceiling. Small over-cap occupancy triggers operational review rather than billing failure.

---

# 31. Full-Capacity Experience

When enrollment is full for new users:

```text
目前 100 / 100，暫停新學員加入。

我們會先把教材品質、生成系統與服務能力升級好，
再開下一批。

[加入候補名單]
```

Do not automatically raise the new-enrollment cap from 100 to 1,000 simply because demand appears.

100 is an intentional operational review checkpoint and new-enrollment gate, not an absolute invariant that blocks returning customer reactivation. All counters display authentic, un-clamped numbers (e.g. `103 / 100`).

---

# 32. Waitlist

MVP may support a lightweight waitlist.

Suggested fields:

```text
waitlist

id
email
created_at
source
status
```

Notification may initially be manual.

A complex referral or waitlist-ranking system is not required.

When operators release waitlist entries via `admin_release_waitlist_children()`:
* Existing paid subscriptions are strictly preserved (`WHERE subscriptions.provider = 'beta'`); a paying customer is never downgraded or overwritten to Beta.
* Releasing a waiting child admits their first free packet when available; activity counts never restore the retired free pilot or grant follow-up entitlement.

---

# 33. Authentication

Authentication provider:

> **Supabase Auth**

Supported parent login methods:

* LINE Login (primary mobile/Taiwan social login, via server-side OAuth2 + OIDC verification in Supabase Edge Functions minting a standard Supabase session);
* Google OAuth (via Supabase Auth);
* Email OTP / Email Magic Link.

Traditional passwords are not required.

For first-time Free Week 1 onboarding, the parent completes the public child questionnaire before authenticating. With Email submission, the final landing action is one trusted server orchestration: prepare the private handoff, request the Supabase Magic Link, then activate only after Auth confirms the request succeeded. A successful trusted Magic Link dispatch starts the brand-new parent's first canonical child and Week 1 generation before the parent clicks the Magic Link. With LINE Login onboarding, the server stores a short-lived opaque OAuth state containing the draft, verifies the LINE OIDC identity on callback, creates or resolves the Supabase Auth user and `parent_line_bindings` record, and for genuinely new accounts provisions the first child and Week 1 job before redirecting with a one-time session hash. The anonymous browser never receives service-role authority and cannot assert that Auth dispatch succeeded.

For a genuinely new Email, canonical `children.parent_id` ownership may therefore exist before the browser has an authenticated Session, but it is owned by the Auth user created/resolved by the trusted Auth dispatch, never by an unauthenticated visitor. Later Magic Link authentication verifies account access, finalizes/cleans the matching handoff, and returns the same already-provisioned child rather than creating another one.

This exception never applies to a pre-existing Auth account. The original account-existence state is captured before the Auth request and preserved across uncertain retries. A pre-existing Auth account receives no pre-auth child mutation and remains auth-first. After authentication it may finalize a first child, or, if an active child already exists, must cross the explicit additional-child confirmation boundary.

Public responses are generic and must not reveal account existence. Existing parents continue to have a direct Email-login path that does not require filling another child questionnaire and does not invoke pre-auth child provisioning.

---

# 34. Future Authentication Options

LINE Login and Google OAuth are now supported alongside Email Magic Link / OTP. Additional regional identity providers (e.g., Apple Sign-In) remain optional future additions.

---

# 35. Child Login

MVP does not require the child to have an account or password.
One LINE Official Account serves three menus. Visitors can sample or start, parents can review progress and manage binding and billing, and children can resume, open review or get help. Derive access from the verified binding, never from the selected menu.

The parent owns the dashboard and billing.

The child primarily interacts with:

* the parent's device (same-device child desk under `/study/:materialId`) or printed Student PDF;
* **Child LINE Official Account Binding** (`child_line_bindings` + 6-digit single-use bind codes in `private_generation.child_line_bind_codes`), allowing a child's own LINE account to receive weekly study cards directly and open `/study` or `/study/:materialId` via revocable `child_line_access_tokens` without parent credentials (strictly isolated in Child Mode: zero parent `/dashboard`, `/billing`, or answer-key access; one child binds at most one LINE user and cannot collide with `parent_line_bindings`);
* parent-issued **Child Study Desk** links (`child_study_desk_tokens`) for independent sharing or same-device study. Both work before LINE binding. Only explicit rotation or revocation invalidates other unexpired links;
* personal notebook;
* optional external AI tools when appropriate.

---

# 36. Parent Capabilities

A parent can:

* authenticate;
* create children;
* edit child profile;
* edit current interests;
* update school progress;
* add context notes;
* start a child's subscription;
* cancel subscription;
* see billing state;
* download current material;
* download historical material;
* download Parent Answer PDF;
* submit feedback;
* view next generation date;
* see simple personalization summaries;
* archive a child.

---

# 37. Child Profile Is Continuously Editable

A child profile is not frozen after onboarding.

Children change.

Examples:

* starts watching a new anime;
* stops playing Minecraft;
* becomes interested in NBA;
* changes favorite game;
* school moves to a new chapter;
* parent notices a new weakness;
* reading becomes too easy;
* exam preparation begins.

Parents must be able to update this information at any time.

---

# 38. Profile Changes Affect Future Materials

Editing a profile must NOT immediately regenerate existing materials.

Correct behavior:

```text
Parent changes interest
↓
Student state updates
↓
Current PDF remains unchanged
↓
Next generation reads new state
```

Completed material is immutable.

---

# 39. Stable Profile vs Dynamic Context

The data model should distinguish relatively stable information from fast-changing information.

## Stable profile examples

* grade;
* textbook version;
* baseline level;
* learning goals;
* weekly time budget.

## Dynamic context examples

* current interests;
* recent anime;
* current games;
* school chapter;
* upcoming exam;
* recent mistakes;
* parent observations.

---

# 40. Student Core Record

Suggested logical structure:

```text
students

id
parent_id
nickname
grade
textbook_version
status
next_generation_at
created_at
updated_at
```

Use nickname by default.

Do not require a legal name.

---

# 41. Student Profile

Suggested logical fields:

```text
student_profiles

student_id
baseline_level
reading_level
vocabulary_level
grammar_level
learning_goals
weekly_time_budget
school_progress
parent_expectations
created_at
updated_at
```

Level representations may initially use simple categorical values.

---

# 42. Student Preferences

Suggested structure:

```text
student_preferences

student_id
interests
favorite_games
favorite_anime
favorite_sports
favorite_topics
disliked_topics
preferred_story_style
updated_at
```

Exact implementation may use arrays, JSONB, or normalized records.

The interface should remain simple for parents.

---

# 43. Student Context Notes

Parents need an escape hatch for information that does not fit a form.

Suggested structure:

```text
student_context_notes

id
student_id
note
created_at
```

Examples:

```text
最近孩子說閱讀太簡單。
```

```text
下星期學校要考 Unit 2。
```

```text
最近一直搞混 do 和 does。
```

```text
最近開始看新的動漫。
```

---

# 44. Parent Onboarding

Recommended first-time flow:

```text
Landing
↓
Free Week 1 CTA
↓
Child core profile
↓
Learning context / interests
↓
Weekly learning rhythm
↓
Parent Email
↓
successful trusted Magic Link dispatch
↓
Service-only first-time activation
↓
Canonical child/profile + capacity state + explicit Week 1 generation job when eligible
↓
Parent may leave the site
↓
Magic Link authentication / account access
↓
Child management / Dashboard
```

The initial form should ideally take only a few minutes.

The first-time landing flow should reuse the same profile fields, validation, and child/profile semantics as authenticated child creation. Do not maintain two incompatible onboarding models. The public flow may persist same-browser progress locally for convenience, but cross-browser completion must use the private server-side handoff described in Section 24.

For a genuinely first-time Email, successful trusted Magic Link dispatch is the trusted threshold that can start provisioning before the parent clicks the Magic Link. The child is owned by the Auth identity created/resolved by the trusted dispatch; the browser itself remains untrusted and receives no ownership authority. The later link click binds account access to the same already-provisioned child and must be idempotent.

A pre-existing Auth account receives no pre-auth child mutation. It remains auth-first, and an account that already owns an active child must explicitly confirm before the landing draft can become an additional child. The public response must not disclose that this returning-account branch was selected.

From the parent's perspective, finishing the landing questionnaire is the only child-data entry step. Authentication must never make the parent re-enter that questionnaire.

---

# 45. Recommended Onboarding Inputs

Core fields:

* child nickname;
* grade;
* textbook version;
* approximate English level;
* current school progress;
* main goals;
* weekly available study time (30–240 minutes for one MVP weekly packet);
* interests.

Optional fields:

* favorite anime;
* favorite games;
* sports;
* known weak areas;
* parent expectations;
* upcoming tests;
* free-text notes.

---

# 46. Learning Memory Is the Core Moat

The long-term defensible asset is not merely the prompt.

It is accumulated learning history.

Over time, the system should know:

* words introduced;
* words repeatedly missed;
* words reviewed;
* words likely mastered;
* grammar taught;
* grammar repeatedly confused;
* reading difficulty trajectory;
* recently used article themes;
* successful themes;
* disliked themes;
* recurring mistake patterns;
* completion history;
* school progress;
* parent observations.

---

# 47. Vocabulary Progress

Suggested structure:

```text
student_vocab_progress

id
student_id
vocab_id
status
first_seen_at
last_seen_at
times_seen
times_correct
times_incorrect
mastery_score
last_material_id
notes
```

Possible statuses:

* `new`
* `learning`
* `reviewing`
* `mastered`

MVP does not require a sophisticated machine-learning mastery model.

Simple interpretable rules are acceptable.

The permanent Student Library separates immutable weekly exposure snapshots from append-only learner evidence. Exposure, generated questions, answer keys, missing feedback, and vague prose are not learner-performance evidence. Evidence-backed mastery requires correct assessed results on two distinct materials with at least seven days between the first and later success. A later explicit incorrect result changes current status to reviewing while preserving the historical mastery milestone. Partial results increment partial/assessed counts only; unknown results cannot grant mastery or regression.

---

# 48. Grammar Progress

Suggested structure:

```text
student_grammar_progress

id
student_id
grammar_topic_id
status
first_seen_at
last_seen_at
times_reviewed
mastery_score
notes
```

Possible statuses:

* `not_started`
* `learning`
* `reviewing`
* `mastered`

---

# 49. Reading Progress

Reading difficulty should be tracked separately from grade.

The system should be able to represent:

* current reading level;
* recent difficulty feedback;
* comprehension accuracy;
* whether reading is trending too easy or too hard.

The first implementation may use simple categories or numeric levels.

---

# 50. Mistake Memory

Repeated mistakes deserve structured memory when practical.

Examples:

* third-person singular;
* do / does;
* be verb confusion;
* tense switching;
* article usage;
* context-guessing weakness.

Do not rely only on free-text historical feedback when a recurring pattern can be represented structurally.

---

# 51. Compact Historical Memory

Production generation must preserve the efficiency principle validated in `eng-tutor`.

As weeks accumulate:

> generation must not require rereading every old full worksheet.

Instead maintain compact history.

Equivalent database concepts should include:

* weekly article theme;
* article hook;
* grammar focus;
* vocabulary summary;
* difficulty;
* feedback summary;
* key mistakes;
* extension idea;
* generated date.

---

# 52. Weekly History Principle

The previous `weekly-index.csv` concept becomes structured production data.

The generation context builder should normally load:

* current profile;
* current preferences;
* current learning state;
* compact weekly history;
* recent feedback;
* relevant mistake summaries.

It should NOT normally load:

> every historical Student PDF in full.

Old full material should only be loaded when there is a specific reason.

The `student-performance-v1` projection lives in claim-time `learningMemory.studentPerformanceEvidence`: at most three recent submissions, twelve incorrect or answered ungraded details, and 44,000 UTF-8 detail bytes. Preserve material/submission identity, stable question/response-unit IDs, server statuses and bounded necessary private prompt/answer/reading notes. Truncation, omitted and unresolved counts remain explicit. Correct and unanswered items contribute aggregate counts only; unanswered means completion, not weakness. Older counts are disjoint, never increment counters on reread or infer mastery. An existing claim, including absence of evidence, remains authoritative after later changes. Private notes must never enter public research queries.

Compact history is bounded working memory, not the permanent record. Targeted lifetime retrieval may include due, weak, prerequisite-relevant, uncertain, mastered, or regressed target IDs and a bounded set of older evidence without loading all historical packets.

---

# 53. `eng-tutor` Relationship

Existing repository:

```text
egger-meow/eng-tutor
```

Role:

> **Curriculum and material-generation R&D upstream.**

The existing project is used to test ideas through real tutoring.

---

# 54. What `eng-tutor` Currently Represents

Relevant reusable principles include:

* learner-specific state;
* curriculum tracking;
* vocabulary tracking;
* grammar tracking;
* school syllabus mapping;
* weekly compact indexing;
* token-efficient history;
* interest-driven reading themes;
* CAP-oriented reading questions;
* 7-15 meaningful core words;
* grammar patterns placed where the learner can use them;
* retrieval-practice homework;
* printable PDF workflow;
* explicit separation between reusable rules and learner state.

These principles should inform the production engine.

---

# 55. Upstream Is Not Production Runtime

The production worker must NOT fetch `eng-tutor` every time a lesson is generated.

Wrong:

```text
Generate Week 8
↓
Fetch Jonathan branch
↓
Copy whatever exists today
```

Correct:

```text
eng-tutor experiment
↓
Review
↓
Validated rule
↓
Intentional port
↓
Production repository version
↓
Normal production generation
```

---

# 56. Why Automatic Upstream Sync Is Forbidden

`eng-tutor` is an experimental environment.

A temporary experiment should not automatically affect 100 paying children.

Examples:

* trying 30 homework questions;
* temporarily changing article difficulty;
* testing a new grammar format.

Production only receives intentionally reviewed improvements.

---

# 57. Upstream Tracking

Production repository should include:

```text
docs/eng-tutor-upstream.md
```

It should record:

* last reviewed upstream commit;
* imported principles;
* relevant source files;
* intentional production differences;
* rejected experiments;
* date of review.

---

# 58. Production Repository Responsibilities

Production GitHub repository owns:

* frontend;
* production prompts;
* curriculum definitions;
* generation rules;
* PDF source templates;
* PDF renderer;
* Supabase migrations;
* Supabase functions;
* billing integration code;
* deployment workflows;
* documentation.

Production repository is:

> **rules and code.**

---

# 59. Supabase Responsibilities

Supabase is:

> **customer state and child memory.**

It owns:

* authentication;
* parents;
* children;
* profiles;
* preferences;
* context notes;
* feedback;
* vocabulary progress;
* grammar progress;
* reading state;
* subscriptions;
* generation jobs;
* material metadata;
* compact weekly history;
* operational settings;
* waitlist;
* private file storage;
* short-lived private pre-auth onboarding handoffs.

---

# 60. Student Data Must Not Live in Git

Never commit real child information into the production repository.

Do not reproduce the old student-branch model in the SaaS.

Production architecture:

```text
GitHub
=
rules

Supabase
=
children
```

---

# 61. Production Curriculum Sources

Shared curriculum assets should live in the production repository.

Examples:

```text
generator/curriculum/
├── vocab-master-2000.*
├── grammar-master.*
└── school-syllabus.*
```

The implementation format may differ from the original CSV/Markdown format.

The content model should preserve the same purpose.

Production curriculum sources also include per-package public-web research metadata. Every new schema 2.3.0 package records real sources, facts, and claims bound to actual canonical reading prose; grounding is never null or not-applicable. Research planning treats time-sensitivity as an internal signal of the selected question: durable creative histories may use evergreen evidence, while time-sensitive questions inspect recent developments and compare durable angles when useful. A strong, reliable, age-appropriate, lexically feasible recent development is preferred only when it serves the learning target equally well or better; otherwise the package preserves an evidence-backed evergreen fallback. This signal is not a canonical learner-profile field.

Historical CAP English exam design knowledge (taxonomy, question recipes, distractor patterns, cognitive depth framework, and benchmark foundation) lives independently under `history_exams/` and `docs/history-exams/` as an assessment-design reference.

Production assessment authoring consumes only the deterministically compiled **authoritative non-holdout CAP runtime bundle**. Raw historical PDFs and heavy visual assets never enter normal weekly generation. For normal assessment/application/comprehension items, relevant authentic CAP knowledge must be consulted before authoring; it is a quality floor and design reference, not a structural template. The item may anchor to, blend, or surpass precedent mechanics after consultation. Intentional vocabulary/grammar retrieval remains exempt when explicitly planned as retrieval.

---

Named-entity factual accuracy is relationship-specific. For claims about a named product, organization, model, version, mode, feature, API, policy, mechanism, or similarly scoped entity, semantic Author/Critic review must verify `exact entity/version/mode -> exact capability/behavior -> exact control flow/condition/limit/qualifier`. Broad topical relevance does not establish that binding, and separately true fragments from different modes/features must never be fused into a false relationship. This is a semantic grounding responsibility, not a deterministic product-keyword validator.

# 62. Vocabulary Source

Vocabulary progression should use an official / appropriate junior-high common-vocabulary foundation, including the existing 1200 + 800 concept used by `eng-tutor`.

Do not blindly force all weekly words to come from a fixed list when a useful topic word is genuinely needed.

A small number of useful extension words may be allowed when clearly identified.

The official 1200 + 800 foundation is a planning and calibration reference, not a deterministic publication allowlist. A production packet must never fail solely because a natural token is absent from that list or because a finite morphology heuristic does not recognize an inflection, derivation, compound, or transparent topic word.

---

# 63. Vocabulary Selection Principle

Treat core vocabulary as **lexical units**, not only isolated words. Each weekly main reading should normally introduce approximately:

> **7 to 15 meaningful core vocabulary items.**

Do not fill the quota with words the child clearly already knows.

Do not choose artificially easy words merely because the learner is in Grade 7.

Do not choose obscure words only to make the worksheet appear advanced.

Vocabulary cards should be almost entirely genuinely new, meaningful, grade-appropriate difficult words. A word already exposed in an earlier packet may recur naturally in reading, questions, examples, practice, or homework, but it must never be labeled `new` or consume the weekly new-word quota.

To strengthen natural language application and collocation awareness, packets are actively encouraged to include **1–2 high-frequency, grade-appropriate phrases or collocations** (e.g. key verb phrases, prepositional combinations), with tolerance up to **3–4 core items**. Do not force phrases beyond pedagogical utility. Phrase/collocation items use the same stable-ID, novelty, status, spaced-review, and tracking rules as single-word items, and appear in the Student PDF under the designated section 「核心單字與片語」.

Include **0–4 review cards, default 0**, only when a word is genuinely difficult/useful and due for spaced review or supported by actual difficulty evidence. Review cards do not consume the new-word quota and must be clearly labeled as review in the Student PDF.

---

# 64. Core Vocabulary Defines Difficulty Ceiling

One of the strongest generation constraints:

> **The hardest meaningful vocabulary in the packet should generally be represented by the week's declared core vocabulary.**

Except for necessary proper nouns:

* article text;
* questions;
* answer choices;
* grammar examples;
* practice;
* homework

must not quietly introduce substantially harder unknown words that are not taught.

If a genuinely difficult word is necessary, the author should normally teach it, support it from context, or rewrite using simpler language.

This is a semantic curriculum objective, not a fixed-list Finisher gate. Deterministic validation must not reject material solely on 2000-word-list membership, token frequency thresholds, morphology guesses, or fixed counts of off-list words. The independent Author/Critic pair owns the learner-aware judgment of whether hidden vocabulary actually makes the packet too difficult. A Critic approval must be based on inspecting the real reading/questions/options/examples/homework against the declared core vocabulary and learner level; a self-authored `lexical-integrity: passed` label is evidence bookkeeping, not proof by itself.

---

# 65. Hidden-Difficulty Validation

Before finalizing a packet, generation should conceptually inspect:

* article;
* questions;
* options;
* examples;
* homework.

For any possibly unfamiliar non-core word:

* confirm it is already known;
* simplify it;
* or promote it to the week's vocabulary.

This requirement prevents the common AI worksheet failure:

> supposedly teaching 10 words while secretly requiring 25 more.

Validation therefore prioritizes semantic Author/Critic judgment over brittle token allowlists. Deterministic lexical heuristics may be used for diagnostics, regression investigation, or non-blocking telemetry, but they must not become publication gates unless they prove an objective integrity error rather than approximate language difficulty. Pre-submit approval must not treat the mere presence of a passed lexical check as sufficient when the actual packet visibly carries substantial untaught learner-level difficulty.

---

# 66. Grammar Source

Grammar progression should use a junior-high grammar framework and actual school progress.

Selection should consider:

* textbook version;
* school chapter;
* existing curriculum order;
* prior grammar status;
* recent mistakes;
* feedback;
* prerequisite concepts.

Do not advance mechanically when a foundational concept remains weak.

Primary grammar instruction should normally advance to a new grade-appropriate unit. Previously taught grammar should reappear naturally through retrieval and application without being promoted back to the main explanation. It may become primary again only when explicit feedback, actual failure evidence, or prerequisite repair justifies repetition.

---

# 67. School Syllabus Mapping

The system should support common Taiwanese junior-high textbook versions.

At minimum the data model should allow textbook-version-aware progression.

The generator should be able to reconcile:

```text
general grammar sequence
+
actual school textbook progress
+
child mastery
```

The school syllabus guides the order.

It does not completely override demonstrated learner needs.

---

# 68. Weekly Package Output

Each weekly production package contains:

1. **Student PDF**
2. **Parent Answer PDF**

No teacher guide is required for the subscription MVP.

---

# 69. Why There Is No Teacher Guide

The original tutoring system is teacher-led.

紙屬英文 is primarily self-study.

The SaaS output should therefore move useful teaching explanation into:

* Student PDF;
* Parent Answer PDF;
* static learning guide.

A separate tutor-facing guide adds unnecessary product complexity.

---

# 70. Student PDF Objective

The Student PDF should be usable without a tutor sitting next to the learner.

It must explain:

* what to do;
* what to notice;
* how to approach the section;
* useful patterns;
* examples where necessary.

It should not merely contain questions.

---

# 71. Student PDF Suggested Structure

A weekly packet may contain:

```text
1. This week's goal
2. Reading / natural dialogue
3. Core vocabulary
4. Vocabulary guidance
5. Reading comprehension
6. Grammar explanation
7. Grammar patterns / shortcuts
8. Guided practice
9. Error correction / application
10. Additional challenge or production
11. Weekly review
12. Homework / retrieval practice
```

Exact section names may vary.

For new Prompt 3.3.3+ lessons, `reading.title` and each `subheading.text` contain English followed by `｜` and a concise Taiwanese Traditional Chinese heading. Preserve the topic and avoid answer spoilers. Web reading shows the Chinese below the English, keeps English-only narration and offers the vocabulary list without losing reading position. PDFs retain both languages. Reviewed display translations may supplement exact historical headings without rewriting released packets.

Under Schema 3.0.0, both Web and Student PDF follow Read First (`Opening -> Reading -> Vocabulary`). Reading passages may use magazine blocks (`paragraph`, `dialogue`, `notice`, `schedule-row`, `subheading`, `fact-box`, `quote`, and deterministic grayscale-safe SVG `diagram`: `timeline`, `compare`, `process`, `stat`), a concise `sourceCard`, and an optional untested `didYouKnowZh` bonus card. On the Web reader, target vocabulary supports tap-to-peek phonetics (`pronunciationHint`) and device TTS (`useSpeechSynthesis`) without spoiling `meaningZh`.

---

# 72. Weekly Length

The initial design target is approximately:

> **8-12 printable A4 pages**

This is a guideline, not a rigid quota.

Packet length should also respect:

* learner level;
* weekly time budget;
* difficulty;
* age;
* amount of new content.

Do not inflate pages merely to look valuable.

---

# 73. Natural Reading First

Reading passages should feel like actual language.

Avoid unnatural sentences written only to force a grammar structure into every line.

Good themes include:

* games;
* anime;
* sports;
* school life;
* technology;
* science;
* everyday situations;
* stories;
* travel;
* culture.

Interest is a hook.

It is not permission to turn every week into repetitive fan fiction.

It is also not permission for generic noun-skinning. Every new production primary reading, including grammar-heavy weeks, should teach specific real-world knowledge researched through an explore, select, drill-down, and verify funnel. Planning order is learning need, target, evidence-led interest exploration, then joint selection of researched angle and information structure/genre. Specific public people, groups, works, and fictional characters are legitimate interest anchors; supported stories and creative processes are substantive knowledge. Apply the shared interest-exploration contract across all authoring executors, without mandatory topic or format quotas.

---

# 74. Theme Memory

The system should remember:

* recent article theme;
* scenario;
* recurring character;
* article hook.

Avoid repeating essentially the same story every week.

Previous themes may intentionally return if:

* the context changes;
* it supports continuity;
* it connects naturally to new grammar.

---

# 75. Reading Comprehension Requirements

Across weekly packets, reading comprehension should include a useful mixture of:

* detail;
* sequence when appropriate;
* inference;
* main idea;
* guessing vocabulary from context;
* author's message / purpose when level-appropriate.

The system should not mechanically require every category in exactly equal numbers every week.

The overall curriculum should preserve CAP-style thinking.

Interest-grounded factual readings normally carry 3–5 concrete propositions. Canonical provenance must close `Source -> Fact -> Claim -> Actual lesson prose`: every claim identifies fact IDs, an allowed canonical reading field, and exact text occurring in that field.

---

# 76. Context-Guessing Questions

Guess-from-context questions should preferably use a declared core word.

Do not introduce a completely new difficult word solely for the purpose of asking the learner to guess it.

---

# 77. Grammar Explanation Style

Grammar should be explained in a way that a junior-high learner can use.

Prioritize:

* recognizable patterns;
* quick decision rules;
* minimal but accurate terminology;
* common confusion comparison;
* clear examples;
* error correction.

Example philosophy:

> first teach the learner how to recognize what kind of answer is missing, then give the formal pattern.

---

# 78. Grammar Tips Belong With the Student

Useful memory tricks and patterns should primarily appear in the Student PDF.

Do not hide the best explanation inside an internal guide.

The learner needs it.

---

# 79. Practice Style

For every level from Week 1 onward, apply the curriculum constitution’s Practice progression to the main lesson in student-facing order. Author and Critic assess the progression without a fixed question sequence or new publication gate.

Practice should include a useful mixture of:

* contextual choice;
* ordering;
* error correction;
* short production;
* reading-linked questions;
* application.

Avoid pages of isolated mechanical fill-in exercises unless repetition is intentionally needed.

Under Schema 3.0.0, packets may use 2–3 adaptive `practice` missions (`mission`, `explore`, `challenge`, `apply`, or classic stages) rather than forcing 4 fixed stage labels, keeping at least one 4-option CAP-depth item in practice.

---

# 80. Homework

Each normal weekly packet should end with retrieval-oriented homework.

Online, the main lesson and review are independently submitted. Main results exclude homework-only questions, including their keys and explanations. A shared ID belongs to practice. Preserve structured review responses. Reject empty submissions, confirm partial ones and count a completed review only when all required answers are present. The printable packet retains both sections.

Week 1 may use lighter homework because it is partly calibration.

For supported follow-up packets, use the short mobile review progression defined in the curriculum constitution. Author and Critic own this calibration. It does not add a publication gate or change existing materials.

Homework should primarily review material already introduced during the week.

It should not suddenly teach a new difficult concept.

Retrieval-oriented homework must use meaningful semantic or sentence context. Bare Chinese-to-English or English-to-Chinese lookup and isolated dictionary-definition questions are prohibited even when marked as intentional recall.

---

# 81. Vocabulary Homework

Vocabulary review may combine:

* matching;
* meaning recognition;
* contextual fill-in;
* word choice;
* short translation;
* simple production.

The goal is retrieval several days after initial exposure.

Short translation remains valid only when embedded in meaningful semantic or sentence context. Context-free flashcard/dictionary prompts such as asking for an English word from a Chinese gloss, a Chinese meaning from an English word, or “what does X mean?” are not valid student-facing assessment.

---

# 82. Parent Answer PDF

The Parent Answer PDF contains:

* complete answers;
* concise explanations;
* reading answers;
* vocabulary answers;
* grammar answers;
* homework answers;
* useful mistake explanations;
* suggested observation points.

---

# 83. Parent Answer PDF and Answer Security

Answers must not appear inside the normal Student PDF or the student web reading projection.

The parent should separately access the answer file or parent summary.

Student-visible data delivered to client browsers MUST NOT contain:
* `answers`;
* parent answer keys or parent explanations;
* internal generation evidence (`grounding`, `qualityEvidence`, `trackingDelta`, `learnerSnapshot`, `learningPlan`);
* inappropriate PII.

Direct querying of complete `materials.canonical_source` by client applications in the browser is strictly forbidden. Student viewing must use a server-authorized, projection-scoped API or RPC (`get_student_material_projection` or `study-desk` Edge Function) that enforces ownership, release status, and minimum privilege.

### Child Study Desk & Share Link Boundary

* `/study` / `/study/:materialId` (accessed via either `child_line_access_tokens` or parent-issued `child_study_desk_tokens`), Child Mode LINE OA replies, and `resolve_child_material_share` (single-week child share link) MUST NEVER return `parentAnswerPdfUrl`, `canonical_source`, parent feedback, billing state, parent `/dashboard` links, or sibling data.
* Parent Answer PDF (`parent_answer_pdf_path`) remains strictly parent-only.
* On the Child Study Desk, post-submission per-question correctness and reference answers (`results`) are visible by default (`children.study_desk_reveal_results = true`) so the child can self-review immediately; parents may toggle `study_desk_reveal_results = false` at any time so the child only sees submission completion without per-question keys.

---

# 84. Parent Weekly Summary

The Parent Answer PDF or dashboard may include:

```text
本週學習重點
```

and:

```text
為什麼這週這樣調整
```

Example:

```text
- 上週閱讀偏簡單，本週提高一階
- do / does 再次加入複習
- 配合學校加入現在進行式
- 文章採用最近喜歡的 NBA 主題
```

This makes personalization visible.

Under Schema 3.0.0 / Renderer 2.0.0, the Parent Answer PDF opens with a 30-second overview card combining weekly focus & estimated time, verified source summary (`sourceCard` / grounding publishers), personalization adjustments & observation points, and the casual dinner-table `parentConversationStarterZh` prompt.

---

# 85. PDF Design Principles

PDFs should be:

* A4;
* home-printable;
* readable in grayscale;
* not dependent on heavy full-page color;
* clear when printed on ordinary printers;
* easy to write on;
* generous enough for answers;
* visually organized but not distracting.

Avoid design that looks good only on a screen.

---

# 86. Canonical Material Source

The system maintains a canonical structured JSON document (`materials.canonical_source`) as the immutable master artifact for every generated packet.

This canonical JSON contains:
* complete authoritative lesson content;
* parent answer keys and explanations;
* generation metadata and curriculum targets;
* audit trails and quality evidence.

Both deterministic PDF rendering and server-authorized student web reading projections are derived from this single source of truth.

For renderer 1.7.0 and schema 2.8.0, optional decorative reading artwork is derived deterministically from the immutable job/week and student-facing title and context. The paper-cut/1 selector and layers must remain reproducible for reprints. Publication caches only the recipe in generation_summary. The authorized projection allowlists recipe fields. No external images, answer data or author-provided SVG are used. Unknown topics retain the text layout. Student print uses grayscale. Parent answer keys remain unchanged.

For renderer 1.8.0, `paper-cut/1.1` fixes polysemous English homonyms, expands teen-topic aliases, and applies a confidence floor (`null` when uncertain) while leaving `paper-cut/1` byte-frozen. For renderer 2.0.0 and schema 3.0.0, `paper-cut/2` lets the Author explicitly pick `{ subject, venue?, mood? }` (or `null`) from the verified allowlisted 128-subject catalog; invalid subjects fail closed. For renderer 2.1.0, `paper-cut/2.1` extends the catalog with the 18-subject `teen-pack.mjs` expansion (146 total subjects) while keeping `paper-cut/1`, `paper-cut/1.1`, and `paper-cut/2` frozen and reproducible. Deterministic Concept Infographics SVG (`timeline`, `compare`, `process`, `stat`) are rendered purely from structured JSON with XML escaping and never accept raw author SVG.

### Compatibility Principle for Existing Materials and In-Flight Submissions:
Historical packets and in-flight submissions remain completely immutable:
1. Past packets authored under legacy schemas (V2.0 through V2.5) are preserved in their exact historical form.
2. The server-authorized projection layer safely adapts past schema variants into clean student projections without mutating historical database rows.
3. No historical migration or retrofitting of `canonical_source` is permitted.

---

# 87. Completed Material Immutability

After a weekly packet is released:

> edits to profile, feedback, or student answer drafts must not mutate that historical canonical packet.

Student interactive answers are stored in a dedicated, isolated draft table (`student_material_drafts`) keyed by stable question IDs and material IDs, keeping the canonical material source completely pristine and immutable.

The parent account submits one immutable student answer snapshot per released material. A submitted packet cannot return to editable draft state. The submission stores answers, self-check state, server-produced item statuses, and submission time independently of the canonical source.

If regeneration is required:

* create a new revision;
* preserve the original audit trail.

Do not silently overwrite history.

---

# 88. Learning Method Is Part of the Product

紙屬英文 should teach students:

> **how to use the packet.**

This learning method is mostly static.

It does not need to be regenerated every week.

---

# 89. Static Student Learning Guide

Recommended route:

```text
/guide
```

The guide should explain an effective learning loop.

---

# 90. Student Learning Step 1: Read First

Students should first try reading without immediately looking up every unknown word.

They should:

* read;
* use context;
* notice what they understand;
* circle unknown words;
* mark confusing sentences.

The goal is to identify difficulty before removing it.

---

# 91. Student Learning Step 2: Circle Unknown Vocabulary

The child should actively mark words that are genuinely unfamiliar.

The system may encourage:

> not every printed word needs to become a memorization item.

Focus on useful and repeated unknown words.

---

# 92. Personal Vocabulary Notebook

Students should be encouraged to keep a small physical English notebook.

Possible entry:

```text
word

meaning

sentence from the packet

my own sentence

why I forgot / misunderstood it
```

The notebook becomes:

> the child's personal weak-vocabulary record.

---

# 93. Student Learning Step 3: Answer Independently

The learner should attempt the question before checking the answer.

Recommended flow:

```text
Try
↓
Finish section
↓
Check
↓
Mark mistake
↓
Understand why
```

---

# 94. Student Learning Step 4: Classify Mistakes

For meaningful wrong answers, students should identify a reason.

Example categories:

* vocabulary unknown;
* grammar misunderstanding;
* misunderstood passage;
* confused options;
* careless reading;
* knew concept but forgot;
* did not understand question.

A short handwritten note is enough.

---

# 95. AI Literacy Is Part of the Learning Method

Modern students should learn:

> how to use AI for learning.

The product's position is not:

> ban AI.

It is also not:

> let AI do the homework.

Preferred philosophy:

> **先自己想，再用 AI 放大學習。**

---

# 96. Correct AI Learning Sequence

Recommended sequence:

```text
Try the question independently
↓
Check the answer
↓
Still don't understand why
↓
Ask AI for explanation
↓
Explain it again in your own words
↓
Try a similar question
```

---

# 97. AI as Explainer, Not Answer Machine

The system should explicitly teach:

> Ask AI "why", not merely "what is the answer?"

Good example:

```text
我選 B，但答案是 C。

不要直接只告訴我答案，
請用國中生看得懂的方式解釋
為什麼 B 錯、C 對。
```

---

# 98. AI Practice Follow-Up

Good example:

```text
我不懂為什麼這裡要用 does。

先解釋規則，
再給我兩題類似題，
不要先給答案。
```

---

# 99. AI Sentence Explanation

Good example:

```text
我看不懂這個句子。

不要直接翻譯整篇文章，
先幫我拆這句的文法結構，
再用簡單一點的方式說明。
```

---

# 100. AI Vocabulary Learning

Good example:

```text
我一直記不住 although。

可以用例句、情境和記憶方式
讓我真的懂這個字嗎？
```

---

# 101. Bad AI Usage

Discourage:

```text
幫我把整份作業寫完。
```

The product should normalize:

> AI as tutor / explainer / practice partner.

Not AI as answer copier.

---

# 102. Asking AI With a Photo

Students may photograph a wrong question and ask an external AI tool.

The learning guide should tell them:

1. photograph only the relevant question;
2. avoid personal information;
3. explain which option they originally selected;
4. ask why the reasoning was wrong;
5. ask for another similar question.

---

# 103. Photo Privacy

Students should be reminded not to upload:

* full name;
* phone number;
* address;
* school ID;
* unrelated personal information

when using third-party AI tools.

---

# 104. AI Brand Neutrality

The learning method may mention tools such as:

* ChatGPT;
* Gemini;
* other suitable AI assistants.

The product must not depend on one external consumer chatbot for this learning method.

---

# 105. AI Usage Is Optional

A student does not need to use AI every week.

AI literacy is:

> an educational advantage and recommended method.

It is not mandatory usage tracking.

---

# 106. Weekly PDF Learning Reminder

The full learning guide lives on the website.

The weekly Student PDF may include a small reminder:

```text
這份教材怎麼用？

1. 先自己讀
2. 圈起不會的字
3. 先作答再對答案
4. 錯題找出「為什麼」
5. 真的不懂，再請 AI 解釋
```

Optionally include a QR code or short link to `/guide`.

---

# 107. Parent Guide

The website should also contain a parent-facing learning guide.

The parent does not need to become an English tutor.

The parent role is:

```text
Provide structure
↓
Give answer access after completion
↓
Observe
↓
Submit feedback
```

---

# 108. What Parents Should Observe

Parents may notice:

* Was it too easy?
* Was it too hard?
* How much was completed?
* Which section was repeatedly wrong?
* Which article interested the child?
* What did the child complain about?
* What did the child enjoy?
* What is school currently teaching?
* Is there an upcoming exam?

---

# 109. Feedback Should Be Easy

Routine online parent questionnaires and completion-rate reporting are retired: online completion and objective accuracy are recorded automatically, while the learner directly records post-submission difficulty feel and next-topic wish in `child_material_reflections` via tap-to-save chips.

Parent input remains optional and low-friction:

* a quiet "補充孩子近況" note for context the system cannot infer from answers (upcoming exam scope, cram school pace, special learning needs);
* paper-mode completion reporting when the child completes the worksheet offline on printed paper;
* historical `feedback` rows remain preserved and editable for backward compatibility.

---

# 110. Learner Reflection & Paper-Mode Fields

Direct learner reflection (`child_material_reflections`) uses tap-friendly optional chips:

* `difficulty_feel`: `easy` / `just_right` / `hard`
* `next_topic_wish`: `keep_interest` / `try_new` / `exam_sprint` / `custom` (+ optional `custom_topic_note` up to 120 chars)

For paper-mode fallback (`feedback`), completion and optional fields remain:

```text
difficulty: too_easy | good | too_hard
completion_rate: 0 | 25 | 50 | 75 | 100
weak_area: vocabulary | grammar | reading | writing | mixed | none
```

---

# 111. Extended Feedback

Optional fields should include:

* mistakes;
* difficult points;
* child comments;
* parent observations;
* current school progress;
* upcoming exam;
* new interest;
* changed interest;
* free-text context.

Keep these fields behind one clearly labeled optional-details control. When expanded, use short prompts and examples so the parent knows what is useful, while allowing any field to remain blank. Existing detailed feedback should expand automatically when the parent returns to edit it.

Suggested logical structure:

```text
weekly_feedback

id
student_id
material_id
difficulty
completion_rate
weak_area
mistakes_text
child_comments
parent_comments
school_progress_update
interest_update
created_at
```

---

# 112. Child Voice

The product should preserve a lightweight way for parents to report what the child actually says.

Examples:

```text
文章太幼稚了。
```

```text
這篇很好看。
```

```text
文法完全看不懂。
```

```text
單字都會。
```

This can be valuable context for personalization.

---

# 113. Feedback Effects

An optional asynchronous Reviewer runs once per new main submission while the worker is enabled. It cannot grade, block submission, claim curriculum jobs, change quotas or request a new packet. Results are advisory. The child sees only child-facing advice when results are released, and the owning parent sees the parent advice. Only an available parent summary may replace the conversation suggestion in the existing LINE completion notification. A new claim can freeze validated advice from its latest eligible submission in private learning memory. Late advice never rewrites snapshots or published materials.

Reviewer may write separate parent and child explanations for up to three scored mistakes. Each explanation must match a current answer, its key and an exact quotation from the supplied reading or question. Explain a possible misunderstanding without asserting motive. Only bounded practice guidance enters private planning. Counts and grades remain server-owned. Ungraded writing stays private and ungraded. Label generated analysis separately from legacy strategy selection and local fallback. A specifically authorized, budgeted replay may replace the advisory report without resubmitting, notifying again or changing any frozen snapshot. Navigation back to a cited item preserves the locked submission. Model calls require a shared daily budget reservation per attempt. Daily cleanup removes Reviewer reports and budget records older than 90 days without altering submissions or frozen generation snapshots.

Feedback affects:

> future materials only.

The parent action is explicitly labeled `送出回饋並申請下一份`. It atomically saves feedback and requests one next packet. Editing or resubmitting the same material feedback remains idempotent and never creates another job or consumes another quota slot. A 0% completion report saves feedback only.

For the interactive web path, the student first submits the whole packet, including any unanswered items. Objective single-choice items with an unambiguous canonical key receive a server-side correct/incorrect status; unanswered items are not counted wrong, and open or ambiguous answers remain ungraded. Correct answers appear in the student reading interface only after whole-packet submission. When planning future packets, Stage 1 Planner consumes this bounded S3 Study Desk `studentPerformanceEvidence` (`student-performance-v1`) as structured `studentPerformanceGuidance`: `incorrectItems` inform targeted review and scaffold calibration via fresh transfer scenarios, `open_review` items remain strictly ungraded/exploratory, `unanswered` counts mean `completion_only_not_incorrect` (never weakness), and private student responses/answers are blocked from public web search queries. The parent then chooses whether to provide optional feedback and explicitly requests the next packet. Skipping feedback must not manufacture a feedback record. A request uses the immutable submission as its source evidence, preserves the four-per-service-month limit, and is idempotent for the source material. Historical paper feedback remains compatible.

For packets created after this submission gate is deployed, the parent answer PDF is also unavailable through private storage until the packet has been submitted. Historical packets retain their prior parent answer access.

Correct flow:

```text
Week 4
↓
Feedback
↓
Memory update
↓
Next scheduled Week 5 generation
```

---

# 114. Generation Must Use Explicit Jobs

Do NOT generate materials merely because some database row changed.

Profile updates, interest updates, and feedback inserts do not directly equal generation requests.

Use an explicit queue:

```text
generation_jobs
```

---

# 115. Generation Job Suggested Structure

```text
generation_jobs

id
student_id
target_week
scheduled_for
status
reason
idempotency_key
attempt_count
rule_version
created_at
started_at
completed_at
error_code
error_message
```

Possible statuses:

* `pending`
* `processing`
* `completed`
* `failed`
* `canceled`

Possible reasons:

* `initial_generation`
* `weekly_generation`
* `manual_retry`
* `admin_regeneration`

---

# 116. Next Generation Time

Every active child may have a requested next generation represented through:

```text
next_generation_at
```

or equivalent scheduled-job logic.

The system should distribute generation workload rather than accidentally scheduling all 100 students at one exact moment when avoidable.

`next_generation_at` is an operational state representing an internal generation deadline. It is not automatically a parent-facing delivery date; its meaning must be interpreted according to the current material and job state. If an unreleased prepared material already exists, that material's `release_at` is the authoritative parent-visible delivery date rather than an advanced generation deadline for a subsequent cycle.

For the first packet only, successful Week 1 Fast Publisher completion sets the actual Week 1 `release_at` to publication time and opens the material immediately. Subsequent packets are requested explicitly by the parent upon whole-packet submission (or paper feedback) under Section 113, with up to 4 materials allowed per service month. Accepted Week 2+ requests begin generation immediately upon request and use the normal Author/Critic → deterministic Finisher lifecycle.

### Trial Boundary & Subscription Pause Clock

Material delivery cadence operates strictly on **service time**, not wall-clock calendar time:

> **首份免費體驗；之後訂多久，就往前走多久。沒權益的日子不存在。**

Only the first packet is free. Active paid subscriptions grant subsequent explicit requests, subject to the existing four-packet service-month quota.

During periods without follow-up entitlement (unpaid trial, lapsed subscription, paused, canceled, past-due):
the generation clock is paused and does NOT advance curriculum weeks or accumulate overdue releases.

When a paid subscription is first activated or resumed after an entitlement gap (**entitlement transitions** such as `beta` / unpaid post-pilot → `active/trialing`, `paused`/`past_due`/`canceled` → `active`, or `none` → `active`):
1. **Clean Candidate Re-anchoring**: An unmaterialized candidate job with ZERO submission history is re-anchored in place to the activation date (delivery on the next calendar day 00:00 in the child's configured timezone), updating its `generation_due_at = release_at - 24 hours`, `material_week`, and `idempotency_key`, resetting `attempt_count` to 0, and synchronizing `source_material_id` to the canonical sequence authority;
2. **Active Claim and Active Submission Protection**: Re-anchoring strictly excludes jobs with an active worker lease (`status = 'claimed'` with `lease_expires_at >= now()`) or ANY in-flight submission (`curriculum_submissions` with `status in ('pending', 'processing')`) across any job status. Active claims and active submissions are never touched, canceled, or reset mid-flight;
3. **Terminal Submission and Failed Status Immutability**: Once a generation job has generated ANY `curriculum_submission` or has reached terminal `failed` status (`status = 'failed'` upon reaching max attempts), its target identity and attempt sequence are strictly immutable. If an unmaterialized job has terminal submission history (such as `quality_rejected` or `technical_failed`) or is in `failed` status, that job is marked `canceled` (preserving its job and submission audit history), and its `idempotency_key` is suffixed to free the slot. A fresh generation job with a brand new job ID is created with tomorrow's anchor, `status = 'pending'`, and clean `attempt_count = 0`, preventing immutable `(job_id, authoring_attempt)` submission primary key collisions on retry and ensuring old failed jobs do not block future calendar slots or pollute parent views;
4. If no pending job exists and the child already has past materials, resumption links `source_material_id` strictly according to the canonical sequence authority (`child_weekly_learning_snapshots.sequence_number` desc);
5. The deterministic Finisher ensures that subsequent weekly jobs are scheduled strictly in the future (`greatest(effective_release_at + interval '7 days', tomorrow)`);
6. Missed calendar weeks are NEVER backfilled or generated retroactively;
7. **Continuous Active Service**: Subscribers holding continuous active paid entitlement maintain rolling weekly cadence without re-anchoring. Routine billing events must never wash away overdue generation deadlines or reset attempt counts; continuous-active overdue jobs remain mandatory and must continue to be pursued.


---

# 117. Executor-Agnostic Generation Worker

Authoring architecture is governed by the canonical executor-agnostic protocol in `docs/production-authoring.md`.

Supported interchangeable authoring executors:

1. **Interactive local agents** (Antigravity, local Codex CLI interactive sessions);
2. **Codex Desktop Scheduler** (scheduled background authoring tasks);
3. **Repository local runner** (`pnpm worker author-local-codex` or helper CLI);
4. **ChatGPT online / manual execution** (staged claims, browser prompt execution);
5. **ChatGPT Scheduled Work** (daily server-side scheduled claims via pg_cron).

Local Windows execution is a primary local environment, but it is an interchangeable adapter of the protocol rather than the exclusive architecture. Production authoring authenticates with an existing ChatGPT login and records the actual authoring model; production authoring must not require an OpenAI API key, Responses API integration, or ChatGPT app/plugin permissions.

Its job is to:

1. read due `generation_jobs`, recover any caller-owned active batch, and allow other workers to remain active because claims are atomically isolated;
2. claim eligible jobs via authoritative batch claim;
3. read production generation rules;
4. load permitted child state from Supabase;
5. generate canonical material source;
6. validate and repair the canonical source locally against the schema bound to its immutable claim contract and the CAP quality floor;
7. submit it through the immutable curriculum submission bridge;
8. leave deterministic PDF rendering and private Storage writes to the GitHub Actions Finisher;
9. recover uncertain submissions by read-after-write status;
10. release only confirmed-unsubmitted claims and record actionable failures.

---

# 118. Worker Reads Three Sources

Normal production generation combines:

## Source A: Production repository

Contains:

* curriculum;
* prompt;
* material rules;
* validation rules;
* output schema;
* PDF style rules.

## Source B: Supabase

Contains:

* current child profile;
* current preferences;
* school progress;
* learning memory;
* compact weekly history;
* recent feedback;
* current job;
* subscription entitlement.

## Source C: Public web research

Contains only public, non-private curriculum-topic information. Search queries may use generalized interest/topic terms but must never transmit child identity, school, grade/level, feedback, mistakes, history, or profile data. Research is batched only after the single authoritative claim; broad discovery may be deduplicated while each job's brief remains isolated.

Concept:

```text
Production rules
+
child state
+
public topic research
=
next packet
```

---

# 119. Worker Does Not Normally Read `eng-tutor`

Normal weekly generation reads:

> the production repository.

Not the experimental upstream repository.

`eng-tutor` is reviewed during curriculum-engine development.

Not during every customer generation.

---

# 120. Scheduled Worker and GitHub Actions

For MVP:

> GitHub Actions should primarily handle CI, validation, build, and frontend deployment.

It should not independently create extra weekly lessons behind the scheduled worker's back.

This avoids two competing generation systems.

---

# 121. Future Worker Migration

The local scheduler and Codex CLI are replaceable orchestration details; the queue, claim, immutable submission, and deterministic Finisher boundaries remain authoritative.

After validation, the worker may intentionally migrate to:

```text
backend scheduler / cron
↓
generation_jobs
↓
LLM API
↓
generation engine
↓
PDF renderer
↓
Supabase
```

A future GitHub Actions based job runner may also be evaluated if appropriate.

That migration must be explicit.

The frontend and core database model should not depend on which worker implementation is currently used.

A future Responses API `web_search` executor must emit the same canonical grounding object. Provider-specific response shapes must not enter the curriculum schema.

---

# 122. Generation Capacity

Operational job limits should be configurable.

Do not permanently hardcode an arbitrary number such as 15 jobs/day as a product rule.

The actual worker limit should be chosen so all promised weekly materials are produced on time.

The public product cap is:

> 100 active children.

The internal job-processing limit is an operational setting.

Every authoring invocation is bounded by the single operational setting `authoring_batch_limit`. This is a configurable per-invocation batch size, not a daily delivery cap. Changing that one setting changes the normal and Week 1 authoring batch ceiling without changing code or prompts.

* overdue jobs receive priority but never bypass the per-invocation batch limit;
* when overdue work is below capacity, eligible normal work fills the remaining slots;
* unused capacity never causes a job that is still waiting for feedback to run early;
* different worker/run identities may hold active batches concurrently; row claims remain atomic so the same job cannot be claimed twice.

Week 1 is enqueued automatically. A successful delivery does not schedule a later packet. The interactive path requires whole-packet student submission and an explicit next-packet request; parent feedback is optional. Historical paper packets retain valid feedback plus an explicit request. Each child may receive at most four packets per service month, including Week 1; unused quota does not roll over. Accepted requests enter authoring immediately and become available when publication finishes, without a fabricated fixed delivery date.

---

# 123. Job Claiming

A worker must claim a job before processing it.

A job with a preceding `source_material_id` requires an owner-scoped explicit request, entitlement and quota, supported by an immutable student submission or historical paper feedback. Passing time never substitutes for that request. A 0% historical paper report saves feedback only. Interactive submissions may be partial or empty; unanswered items are not wrong and no minimum completion threshold is imposed.

Claim priority is mandatory work first, then earliest `generation_due_at`, then oldest creation time. Claiming must remain atomic under concurrent workers.

Two workers or retries must not successfully generate the same target release twice unintentionally.

Use:

* atomic state transition;
* idempotency key;
* appropriate unique constraints.

---

# 124. Idempotency

Retries must not produce accidental duplicate materials.

A generation target should have a stable key such as:

```text
student_id + target_week + generation_revision
```

or equivalent.

---

# 125. Failed Job Behavior

Failures must never silently disappear.

On failure:

```text
status = failed
attempt_count += 1
error_code = ...
error_message = ...
```

Operator must be able to:

* inspect;
* retry;
* cancel;
* regenerate.

---

# 126. Quality Failure vs Technical Failure

A lesson may technically generate but still be poor.

The system should distinguish:

* technical failure;
* quality rejection.

Future operator flow should allow:

* reject;
* regenerate;
* replace.

During early beta, manual quality inspection is acceptable.

Quality-rejected authoring retries automatically up to five attempts. After attempt five, the Finisher may deliver a valid and renderable candidate only when every remaining rejection belongs to the explicit code-reviewed soft pedagogical allowlist. The rejected submission and evidence remain immutable; the delivery is recorded separately as `delivered_with_quality_override` with an override reason and is never represented as passed or completed. Material/job completion, immutable rejection, and the separate override outcome must commit atomically so no candidate becomes releasable before all three records exist. Invalid schema, missing required content, package identity/grade/grade-stage mismatch, workload rejection under Section 205, progression-integrity failures, broken rendering, storage failures, PII or safety violations, grounding/provenance failures, and corrupted artifacts are never bypassable.

---

# 127. Completed Job Metadata

Every completed generation should preserve:

* job ID;
* student ID;
* target week;
* prompt / rule version;
* generator version;
* model identifier;
* generation timestamp;
* relevant input snapshot identifiers;
* artifact paths.

---

# 128. Traceability

If a parent reports:

> Week 8 is weird.

An operator should be able to determine:

* which rules generated it;
* which model generated it;
* which feedback was available;
* which profile state was used;
* which curriculum state was used.
* which public sources, facts, and authored prose claims grounded it;
* for a fast-moving interest, which recent and durable candidates were considered and why current or evergreen best served the learning target.

---

# 129. Prompt Versioning

Production prompt files belong in Git.

Do not place the primary prompt only inside a mutable database field for MVP.

Git provides:

* history;
* review;
* rollback;
* commit identifiers.

Every material should record the relevant git-based rule / prompt version.

The deployed authoring contract is authoritative for new claims; the repository manifest describes the desired release. Release rel_1.9.1 keeps Engine 1.9.0, Schema 2.6.0, Worker 1.8.0, and Quality Profile 1.2.0 while advancing Prompt to 2.14.1 and Renderer to 1.6.1. The prior rel_1.9.0 contract (Prompt 2.14.0, Renderer 1.6.0) and supported rel_1.8.2 claims (Engine 1.8.2, Schema 2.5.0, Prompt 2.13.2, Worker 1.7.2, Renderer 1.5.0) retain their immutable bundles and metadata. Resolve fresh production contract state for subsequent operations; activation evidence is recorded in docs/evaluations/2026-09-18-prompt-patch-release.md. Deploy and verify compatible consumers before activation, and preserve each existing claim and submitted artifact under its original contract. The submission bridge also accepts Schema 2.4.0 for in-flight compatible packets; it preserves server-owned claim fingerprints and immutable attempt contents. Prompt 2.14.1 is the consolidated active baseline: production model context reads the compact plan/author/critic/repair suite directly instead of concatenating historical overlays. Prompt 2.14.0 and earlier suites remain frozen historical inputs for provenance and legacy interpretation. Future permanent prompt improvements must create a new release identity rather than mutate an activated prompt directory or resume an indefinitely growing overlay chain.

Schema 2.6 supports four opening choices: a reflection question, observation, reading purpose, or direct reading. Instruction may use prose, bullets, comparison tables, steps, worked examples, or error analysis. Choose formats for the learning task and learner needs; neither a question opening nor a fixed sequence or quota of block types is mandatory. Use recent opening, teaching, and response-format history to notice mechanical repetition, while allowing repetition with a pedagogical reason. Supported historical packages retain their original structure and provenance.

---

# 130. Model Versioning

Every material should record the model used.

Do not assume "latest model" is sufficient for auditability. Model identifiers are provenance, not a fixed submission whitelist. Accept any actual non-empty model identifier under the same curriculum validation rules. Executor defaults do not constrain submission compatibility. Never relabel output to impersonate a different model.

---

# 131. Weekly Materials Table

Suggested logical structure:

```text
weekly_materials

id
student_id
week_number
revision
generation_job_id
status

student_pdf_path
parent_answer_pdf_path
source_path_or_payload_reference

article_theme
article_hook
grammar_topics
vocabulary_summary
learning_adjustment_summary

prompt_version
generator_version
model_name

generated_at
released_at
created_at
```

---

# 132. Weekly Material Summary Replaces Full-History Reading

`weekly_materials` should contain enough compact metadata to support future generation without opening historical PDFs.

Every completed canonical material also has one immutable weekly learning snapshot. Its `sequence_number` is the stable one-based ordinal of the child's canonical delivery chain and is the only authority for parent-facing `Week N` labels. `material_week` remains a source package label and wall-clock week differences must not define the sequence.

Suggested summary fields include:

* theme;
* hook;
* grammar topic;
* core vocabulary;
* difficulty;
* major mistakes;
* extension idea;
* parent feedback summary.

---

# 133. Subscription Provider

Use NewebPay for all new purchases. Keep legacy reconciliation separate until all outstanding payments, refunds and subscriptions are settled. Credentials are server-only. A local form check does not prove provider acceptance.

---

# 134. Subscription Table

Suggested logical structure:

```text
subscriptions

id
student_id
provider
provider_customer_id
provider_subscription_id
status
plan_code
price_twd
current_period_start
current_period_end
cancel_at_period_end
created_at
updated_at
```

Subscription history for operations is recorded separately in append-only subscription_lifecycle_events. subscriptions remains authoritative for current state. Lifecycle events record only transitions observed after instrumentation begins; historical curves must never be fabricated from the current row.

---
# 135. Subscription States

Possible internal states:

* `trial`
* `active`
* `past_due`
* `canceled`
* `expired`

Additional provider-specific states may be mapped internally.

---

# 136. Child ID in Billing Metadata

Use a random merchant order number. Resolve the child and owner from the private order. Do not send child profile data to the provider.

---

# 137. Billing Webhook

Verify provider, merchant, authenticity, success status, transaction, currency, amount, installment and mandate against the order before recording payment. Reject mismatches and stale events. A browser redirect or a mandate setup alone never grants access. Record each trade and period once in the same transaction as the child subscription and lifecycle change.

---

# 138. Entitlement

Generation uses authoritative database entitlement; a child profile alone is insufficient.

* **First-packet trial**: an admitted active child with a Beta trial and no existing canonical material can finish their initial source-free job without card details or a registration-based expiry. Waiting children cannot claim it. It does not grant any follow-up request.
* **Paid follow-up**: new second/later packets require an active paid entitlement covering the current time. Both interactive and historical-paper request RPCs, job insertion and both claim paths enforce this rule. Feedback alone remains available without paid entitlement.
* **Cutover protection**: eligible pending/claimed jobs recorded in `private_generation.pre_trial_cutover_jobs` during the November 16 migration may finish even without a current subscription. Newly inserted jobs cannot gain this protection. Existing completed packets and submissions remain unchanged.
* **Corrective replacement**: an authorized replacement fixes an already granted packet and does not consume a new free trial or follow-up quota.
* **Internal tests**: existing operator-owned internal-test/test-session entitlement bypasses billing, never consumes public capacity, and retains the same production quality pipeline.

The retired global pilot remains disabled permanently. No rolling activity threshold, subscription cancellation, profile edit or account login can reactivate continuing free service.

---

# 139. Cancellation

Recommended behavior:

* stop further scheduled charges on termination. Keep access through the paid period or calculate a refund pro rata for the unused service days on immediate termination, based on the actual amount paid.
* already generated historical materials remain accessible to the owning parent while the account remains available;
* future generations stop when entitlement ends;
* when a parent resubscribes after an arbitrary cancellation gap (e.g. 3 months), the service resumes with the **next unconsumed material** in the sequential curriculum;
* the release cadence is re-anchored to the resumption date without backfilling or catching up missed calendar time;
* `child_weekly_learning_snapshots.sequence_number` is the sole canonical parent-facing Week N authority; week numbering represents completed educational packets in service sequence, not elapsed calendar weeks.

Exact legal/refund language must be displayed appropriately before paid launch.

---

# 140. Pricing Configuration

The web and Edge Functions import the shared billing catalog. Versioned database rows authorize orders and are checked for parity. Preserve historical prices for previous contracts. Capacity remains 100 children. For monthly renewals before expiry, set up a no-charge monthly mandate keyed to the Taipei expiry day. Show pending, scheduled and paid separately. Only verified payment extends access. Other charges start at checkout. Service months begin at the later of first payment and the prior paid expiry in Taiwan time. Preserve the old quota clock until then. Early purchases never request Week 2. Months without the original day use the last calendar day, then return to the original day when possible. Manual requests and the Week 2 request included in checkout use this same anchor.

---

# 141. Supabase Core Tables

Expected logical entities:

```text
parents
parent_line_bindings
students
student_profiles
student_preferences
student_context_notes

student_vocab_progress
student_grammar_progress
student_learning_state

weekly_feedback
weekly_materials

generation_jobs
subscriptions

enrollment_settings
waitlist

private short-lived onboarding handoffs
private short-lived LINE OAuth states
```

The final physical schema may normalize or combine some entities if ownership and semantics remain clear.

---

# 142. Parent Table

Suggested:

```text
parents

id
user_id
display_name
created_at
updated_at
```

`user_id` links to Supabase Auth.

---

# 143. Enrollment Settings

Suggested concept:

```text
enrollment_settings

capacity
status
updated_at
```

Active count should preferably be computed from authoritative child / entitlement state rather than manually typed when practical.

---

# 144. Private Storage

Generated material belongs in private Supabase Storage.

Example:

```text
students/{student_id}/{week}/{revision}/student.pdf
students/{student_id}/{week}/{revision}/answer.pdf
```

Exact naming may change.

---

# 145. Signed Downloads

Parent downloads should use authenticated access or short-lived signed URLs.

Do not expose permanent public PDF URLs.

Release-time email is a transactional notification and scoped convenience access, not the material-delivery authority. A completed package remains unavailable until `release_at`; at release it becomes available in the authenticated Dashboard independently of SMTP health. The notification goes only to the parent account/login email in V1, contains no attachments, and links through a revocable 90-day token scoped to one parent, one child, and one released material. Only a token hash is persisted. Token authorization depends on token validity plus completed/released material state, not the email delivery acknowledgement, so a provider-accepted message survives a worker crash before `sent_at` is recorded. The scoped resolver may issue 30-minute private-Storage URLs for that package's Student PDF and Parent Answer PDF; it must never create a general session or expose another package. The browser may retain the raw token only in tab-scoped session storage after removing it from the address bar. Future work may add a verified alternate delivery email, but V1 has no alternate address or unsubscribe control for this core transactional notification.

> **Email = notification + scoped convenience access. Dashboard = canonical authenticated material history.**

---

# 146. Privacy Principles

The product deals with minors.

Data minimization is mandatory.

Do not require information merely because it might be interesting.

A first-time visitor's pre-auth onboarding draft is customer data and must be treated as private even before an account exists. It must live outside browser-readable public tables, direct `anon` / `authenticated` table access must be revoked, and access must occur only through narrow reviewed handoff functions. The handoff URL must contain only a high-entropy opaque token; the database stores only its cryptographic hash. The pending draft expires quickly. After successful binding, the pre-auth Email and draft payload are scrubbed immediately while the minimum opaque binding record required for idempotent retry may remain.

---

# 147. Child Personal Information

Prefer:

* nickname;
* grade;
* textbook version;
* learning information.

Avoid requiring:

* legal name;
* exact home address;
* exact birthdate;
* school ID;
* unnecessary school identification.

---

# 148. Git Privacy

Never commit:

* real child profile;
* parent email;
* private feedback;
* generated private PDFs;
* subscriptions;
* authentication data.

The production repo can remain private during MVP, but privacy rules must still assume Git is not a customer database.

---

# 149. Row Level Security

RLS is required for exposed Supabase data.

A parent must only access records that belong to their own children.

Equivalent ownership rule:

```text
auth user
↓
parent
↓
owned student
↓
owned child resources
```

The private pre-auth onboarding handoff is not an owned child resource yet and must not be made browsable through RLS. It stays in a private schema with direct client table privileges revoked; narrow security-definer functions enforce creation, expiry, matching authenticated Email, one-time binding, and idempotent retry.

---

# 150. RLS Coverage

Ownership protections apply to:

* parent_line_bindings;
* child_line_bindings (parent `SELECT`/`DELETE` only; `child_line_bind_codes` and `child_line_access_tokens` remain `service_role`-only);
* students;
* profiles;
* preferences;
* context notes;
* feedback;
* materials;
* student material drafts (`student_material_drafts`);
* immutable student submissions (`student_material_submissions`) and submission/request RPCs;
* student material projections (`get_student_material_projection` RPC);
* subscriptions;
* signed file access.

---

# 151. Service Role

Supabase service-role credentials are server-only.

Never expose them to:

* browser JavaScript;
* public repository;
* static Cloudflare Workers asset bundle.

---

# 152. Browser Configuration

The browser may receive only intentionally public Supabase client configuration such as:

* Supabase project URL;
* publishable / anon key.

Security must come from:

> authentication + RLS.

Not from pretending client configuration is secret.

---

# 153. Logging Privacy

Learning event rows are private operational data, retained for 90 days and purged by a service-only worker command in the existing scheduled workflow. They are not anonymous because an authorized operator can resolve the opaque material ID. Browser roles have no direct table access; the narrow event RPC checks ownership, completed/released state and parent-answer submission gates. Retention cleanup deletes event rows only, preserving historical curriculum and student state. Scheduler execution and expired-row counts must be verified operationally.

Operational logs should prefer opaque IDs.

Avoid logging:

* full lesson content;
* parent free-text feedback;
* personal child details

unless genuinely necessary for debugging.

---

# 154. Frontend Hosting

Production frontend hosting:

> **Cloudflare Workers Static Assets at `https://paperbond.jjmowlab.com`**

The MVP frontend remains a static SPA. It is built with root-relative routes and assets and deployed from GitHub Actions without browser access to server secrets.

---

# 155. Frontend Stack

Recommended:

* React;
* Vite;
* TypeScript.

The exact UI library is not a core product contract.

---

# 156. Cloudflare Workers Static Assets Routing

Routing must work correctly when directly opening internal URLs.

Workers Static Assets must serve the SPA entry for extensionless deep links such as `/dashboard`, `/children/:id`, and `/billing` through Wrangler's `single-page-application` not-found handling.

Do not restore the former repository-prefix base path or copied `404.html` workaround. Do not ship a dashboard where browser refresh produces a host-level 404.

---

# 157. Backend Responsibilities

The Cloudflare Workers static asset bundle must not contain privileged backend logic.

Backend / server-side responsibilities include:

* billing webhooks;
* privileged admin actions;
* generation orchestration helpers;
* signed file logic where necessary;
* service-role database access.

Use Supabase Edge Functions or another appropriate server-side component.

---

# 158. PDF Rendering Architecture

PDF generation should be treated as its own deterministic component.

The existing `eng-tutor` Playwright/Chromium renderer is a useful upstream reference.

Production implementation may port or redesign it.

Requirements:

* server-side or trusted-job execution;
* A4;
* repeatable layout;
* no secrets in client;
* no committing child source to Git.

The exact execution environment should be chosen during implementation based on Chromium / rendering support.

Authenticated PDF downloads use a scoped `material-pdf` endpoint. Existing inspected publication PDFs are reused; missing objects and expired derived caches enter a separate, idempotent artifact queue keyed by material, revision, renderer version, and output kind. Trusted Node/Playwright execution on the existing GitHub Actions runner processes this queue, with one active ten-minute lease, stale-worker rejection, and explicit retry after failure. Student exports replay only the immutable canonical Student projection, never drafts or submissions. Generated caches are reusable for thirty days and signed download URLs last sixty seconds. Cache expiry does not delete an object; historical publication files are preserved.

This additive recovery strategy retains the existing publication contract: Week 1 Publisher and normal Finisher still render, inspect, and privately store both PDFs before completion. It does not claim reduced initial publication cost. Decoupling publication from PDFs or deleting historical objects requires a separately verified contract change. No browser-rendering cloud service is assumed or newly purchased.

---

# 159. Public Routes

Recommended MVP routes:

```text
/
```

Landing / marketing / onboarding / login entry.

```text
/dashboard
```

Parent dashboard.

```text
/children/new
```

Create another child after authentication.

```text
/children/:id
```

Child overview.

```text
/children/:id/edit
```

Edit profile and preferences.

```text
/children/:id/materials
```

Material history.

```text
/assessment
```

Parent assessment overview and child diagnostic selection hub.

```text
/children/:id/assessment
```

Direct assessment for a specific child.

```text
/feedback/:materialId
```

Weekly feedback.

```text
/guide
```

Student / parent learning guide.

```text
/about
```

Founder story.

```text
/billing
```

Billing overview.

```text
/waitlist
```

Capacity-full state.

Additional legal routes may be required before paid launch.

`/sample` is an anonymous interactive experience using a clearly labelled public synthetic fixture and the same Student lesson rendering components as authenticated materials. Demo answers stay in a separately versioned browser-local key, never enter student RPCs, never consume quota, and never trigger generation. Submission reveals demo reference answers and locks the demo until an explicit reset. Open questions remain ungraded; unanswered is not incorrect. The matching downloadable blank A4 Student PDF comes from the same immutable synthetic source. Public demo answer keys are public fixture data, not an authorization boundary for real materials.

```text
/study
/study/:materialId
```

Optional parent-enabled Child Study Desk routes accessed via a revocable per-child token (`?t=<token>`, captured to `localStorage` and stripped from the URL). Both routes set `<meta name="robots" content="noindex, nofollow">` and hide the parent `FloatingLineConcierge`.


---

# 160. Parent Dashboard

Main dashboard should be child-centric.
Authenticated `/materials/:materialId` shows read-only synced progress. Parents may explicitly confirm paper completion, review submitted results, add parent feedback and request the next packet. The separate `?view=preview` worksheet starts blank and discards practice, self-check and homework on exit. Neither view writes student answers, navigation or learning events. Use the child desk for formal online work. Recheck ownership before reusing a session-scoped immutable lesson. Load PDF links only on demand or for legacy/fallback display.

The primary released-material action depends on progress (share the desk, view progress, review results and suggestions, prepare the next packet, or check production status). Its progress is
read from the authorized draft/submission APIs: ready to answer, saved draft,
submitted, or next packet requested. A failed progress read must show uncertainty
and a retry, without blocking entry to the material. Prepared and generating
states retain the single immediate-next-delivery surface below. For an unstarted packet, keep same-device child mode and parent reader access beside the share action. Copying an invitation does not confirm delivery or learning.
Group sharing and same-device study under the child handoff, with the passwordless access explanation next to the share action. Keep the parent reader entry outside that group. The dashboard refreshes the current material's cloud progress when the tab becomes visible again.
For a submitted Week 1 with confirmed lack of entitlement and no accepted follow-up, the parent results view shows one child-scoped billing action and a deterministic recommendation grounded in scored answers and available child reflection. Never display this offer on the child desk.
Segmented review shows the question count and remaining work. Optional word tiles use only visible prompt and vocabulary content and save ordinary editable answers. Never expose keys or treat input as evidence of correctness.

The interactive reader provides a 10-minute starter guide and a 3-stage learning plan
(Stage 1: 先讀先試約 10 分鐘; Stage 2: 理解與練習; Stage 3: 複習與作業), with clear
stage badges and an unhurried "pause and leave" capability that records the resume cursor
(chapter and question ID) across devices. Draft answers auto-save to cloud storage without
imposing a rigid time limit or promising that the entire packet completes in 10 minutes.
An intentional selection of one to three English words in the passage opens the lookup card and queries the existing dictionary service directly. A featured core word offers a context clue and pronunciation before revealing its Chinese meaning on request during practice. The reading view and passage preview use the same lookup card.

The interactive reader keeps answer controls read-only after submission while
reading and device TTS remain available. Submission status failures block answer
editing and submission until retry succeeds. Pending saves block in-app navigation
and switching to the printable view; browser document exits show an unsaved-work
warning. Submitted packets place a clear Next-Step Panel (`MaterialNextStepPanel`) at
the top of the completion summary, allowing the parent to request the next packet immediately,
view monthly limit status, or optionally provide learning observations, while detailed
per-question answer keys are housed in a collapsible details section. Optional feedback
editing saves only feedback for submitted packets; the next-packet request remains an
independent, explicit action. Historical paper feedback (`answer_unlock_requires_submission=false`)
keeps its established atomic request path. Direct feedback links resolve the specific
owned released material independently of history pagination and offer a return
to that material and the dashboard. Text inputs are typed responses, not stored
pen strokes.

The dashboard and history use the same authorized progress state for status and inline
feedback entry. Missing parent feedback must never imply that a submitted packet is
unstarted. After submission, parents may add or edit observations inline without
returning to the reader. Request acceptance, quota exhaustion, and failed or canceled
requests never remove the reader's optional feedback entry; saving and skipping also
leave a way to reopen it. Observation editing preserves prior parent-reported fields.
Expandable learning details must have full-row, keyboard-accessible controls with
visible open/closed states and restrained, reduced-motion-aware transitions. Closing
optional feedback preserves unsaved edits within the mounted material; closed content
is inert and excluded from keyboard navigation. Saving gives an in-place confirmation
and restores focus to the feedback entry. Save-only feedback remains independent of
next-material requests. Parent-facing summaries translate known curriculum identifiers
and technical terms without changing source evidence or inventing skill attribution.
Feedback remains available for later planning, without promising inclusion in an
already-frozen generation snapshot. Request confirmations must not invent delivery
dates or personalized teaching directions. Evidence details use progressive disclosure,
and online counts explicitly exclude paper answers that were not entered online.

On the dashboard, released materials display an objective Parent Evidence Card
(`MaterialEvidenceCard`) summarizing completed items, correct/incorrect/unanswered counts,
and curriculum adjustment reasons based solely on verified data. Unanswered items are not
marked incorrect, and open review items are clearly labelled as self-check references rather
than scored. For materials released more than 48 hours without online activity or paper
reporting, a low-frequency, optional Learning Barrier Card (`LearningBarrierCard`) offers
practical starting recommendations (no time, cannot print, too hard, not interested, missed email)
or historical paper self-reporting (`paper_started`), and provides a server-enforced 7-day dismissal.
Barrier check-ins never create unverified feedback records, alter difficulty automatically, or
trigger generation jobs.

The authenticated material area states that each finished weekly package appears there and a notification is sent to the login email. Email failure never removes or rolls back a released material. A valid email token used by its matching authenticated parent redirects to the canonical material area with the token removed from the visible URL; another signed-in account remains in narrow scoped-token mode and receives no access to the token owner's Dashboard.

The dashboard may include a compact Student Library summary and sequence-cursor timeline. It must use parent-safe, evidence-backed language: targets without explicit assessment remain learning/uncertain, and mastery is labelled as supported by spaced results rather than inferred from completion. It must not expose canonical source, prompts, model reasoning, mastery scores, confidence jargon, or internal curriculum machinery.

Example:

```text
我的孩子

Jonathan
國一 | 翰林
訂閱中

本週教材
[下載學生教材]

家長答案
[下載答案]

下一次交付
8月19日（三）開放下一份教材

本週回饋已收到。

[編輯孩子資料]
```

## Temporal Horizon Invariant

The parent dashboard has a maximum temporal horizon of the **current learning state plus exactly one immediate next parent-visible event**.

* The dashboard displays the current released material (Week N) and the immediate next delivery (Week N+1). It must never expose `Week N+2` or subsequent internal queue cycles while the parent is operating on Week N.
* When an unreleased prepared material exists, its `release_at` is the authoritative next-delivery date.
* Later queued cycles, queue jobs, and generation deadlines are internal operational state and must not leak into the parent card.
* When a prepared material exists alongside a released current material, there is exactly one unified next-delivery surface rendered in the card.
* Feedback copy must remain neutral and factual (e.g. `本週回饋已收到。`) without asserting unprovable causal promises about already-generated materials.

---

# 161. Multiple Children UI

Multiple children should appear as independent cards or sections.

Each shows:

* grade;
* subscription status;
* current week;
* immediate next parent-visible delivery;
* feedback status.

Never make the parent guess which child a PDF belongs to.


---

# 162. Edit Profile UX

Editing should clearly state:

> 更新會影響之後產生的教材，不會改掉已經產出的教材。

Interests should be easy to add/remove.

Free text should remain available.

---

# 163. Marketing: Why Paper

The landing page may explain:

* paper reduces competing digital distractions during the study session;
* learners can annotate naturally;
* handwriting supports active work;
* completed work is visible to parents;
* students do not need to navigate another app.

Avoid exaggerated scientific claims without evidence.

---

# 164. Marketing: Why AI

The message is not:

> AI will study for your child.

Preferred message:

> **讓孩子提早學會怎麼用 AI 學習，而不是用 AI 交作業。**

---

# 165. Marketing: Parent Effort

A core value proposition:

> Parents do not need to design worksheets every week.

Parent responsibilities remain lightweight:

```text
Tell us about the child
↓
Open online material or print a blank worksheet
↓
Review submitted results
↓
Optionally add observations
↓
Explicitly request the next packet (up to four per service month)
```

---

# 166. Marketing: Why Not Just ChatGPT

The website may explain the difference without attacking ChatGPT.

A generic chatbot starts from a prompt.

紙屬英文 maintains:

* curriculum;
* progress;
* previous themes;
* previous mistakes;
* weekly history;
* feedback;
* printable structure;
* future scheduling.

The value is:

> **continuity and educational systemization.**

---

# 167. Marketing: Why Not Just a Workbook

A static workbook is consistent but generic.

紙屬英文 aims to be:

> consistent and personal.

Example:

```text
一本參考書不知道孩子上週把 do / does 全做錯。

紙屬英文知道。
```

---

# 168. Analytics and Early Funnel

The seven-step first-time Free Week 1 acquisition funnel is defined in this order:

```text
landing view
→ sample click
→ free trial CTA click
→ child form start
→ email submit
→ child created
→ onboarding complete
```

`child_form_start` occurs when the visitor actually begins interacting with the child questionnaire, not merely because the landing component exists on the page. For the new first-time path, `email_submit`, `child_created`, and `onboarding_complete` are server-authoritative events emitted only after trusted Auth dispatch/activation reaches the corresponding state. The browser must not duplicate those events.

`auth_complete` is a secondary account-access / engagement metric. It may occur later when the parent opens the Magic Link and obtains an authenticated browser Session. It is not part of step-to-step acquisition conversion or drop-off, because a genuinely new parent's child and eligible Week 1 job may already exist before that click.

After acquisition, downstream lifecycle signals continue to include Week 1 generated, Student PDF downloaded, feedback submitted, paid conversion, and month-2 retention. Analytics must preserve first-party attribution across the Magic Link without putting child data or parent Email in analytics metadata.

Interactive learning uses a separate private `material_learning_events` stream: material opened, first answer input, save failure, whole-packet submission, optional feedback saved, explicit next request, and Student/Parent PDF download. Browser observations are best effort; submission, feedback and next request are recorded by server triggers in the same transaction as the authoritative state change. Browser RPCs cannot assert server transitions. Public synthetic demos and internal-test children are excluded. Events accept no arbitrary metadata, answer text, lesson content, personal identifiers, URL or access token; only an opaque material ID, fixed event name, origin and first timestamp are stored. Deduplicate by material, event, stage and actor role. Do not backfill pre-instrumentation history.

For the child activation funnel, count the first saved question response, not a preloaded draft or reflection. A D1 return is a child opening the desk or material on the next Taipei calendar date after the earliest saved child answer (desk submission is fallback evidence). Review submission is a separate event. Count blueprint views only at 50% visibility. A share action or unlock click does not prove delivery or payment.

Active learning day signals are derived from recorded answer modification timestamps across distinct calendar UTC dates (`active_days_count`, `active_dates`). These represent actual distinct days of student activity rather than artificial session counts or continuous engagement hours.

Support and barrier signals use an additive `material_learning_checkins` record per material. It stores fixed barrier values (`no_time`, `cannot_print`, `too_hard`, `child_not_interested`, `missed_email`), a self-reported paper start timestamp (`paper_started_at`) for historical paper materials (`answer_unlock_requires_submission=false`), and a server-governed dismissal timestamp (`dismissed_until`). Checkins are accessible only by the owning parent via authoritative RPCs. Check-in actions do not alter the student's mastery profile or automatically trigger next-packet generation jobs.

Second-packet usage joins the canonical weekly snapshot sequence number 2. Missing sequence remains unknown. Counts over the rolling retention window are descriptive signals, not a clean cohort conversion rate or proof of learning. Downloads mean bytes obtained and browser download initiated, not confirmed printing.

Existing-parent direct login and the explicit additional-child confirmation/discard branch are separate valid paths and must not be misrepresented as first-time acquisition.

---

# 169. Core Early Metrics

Important metrics:

* signup conversion;
* profile completion;
* Week 1 generation success;
* PDF download rate;
* feedback submission rate;
* first-packet free-to-paid conversion;
* month-1 to month-2 retention;
* active children;
* generation failure rate;
* regeneration rate.

---

# 170. Primary Validation Metric

The most important early product signal is not number of generated PDFs.

It is:

> **Do parents keep using and paying after experiencing multiple weekly cycles?**

---

# 171. Secondary Learning Signal

Another important signal:

> Does Week 2 visibly become more appropriate after Week 1 feedback?

If not, the product's central personalization promise is not working.

---

# 172. Operational Admin Needs

During beta, operator must be able to inspect:

* active children;
* pending jobs;
* overdue jobs;
* failed jobs;
* generation attempts;
* subscription state;
* storage artifacts;
* feedback;
* capacity;
* material email delivery status, attempts, last error, and sent time;
* scoped-link expiry/revocation state.

A polished admin app is not required initially.

Supabase Dashboard plus targeted internal tooling is acceptable.

The targeted Admin Overview uses one primary three-stage pipeline: `READY TO CLAIM`, `AWAITING FINISHER`, and `FINISHER DONE`. Membership is exhaustive for active jobs and is derived from the current job and latest matching authoring attempt only. Claimed jobs remain visible before submission, and `technical_failed` Finisher work remains retryable in `AWAITING FINISHER`. Each job row links to the child/week Debug Inspector. Capacity is summarized as service children versus capacity, waiting count, and total demand, where total demand is service children plus waiting children plus released-not-converted children. The current engine manifest is declared by production repository code as the canonical runtime specification (`CURRENT_ENGINE_MANIFEST`). Expected versions are synchronized with the active engine manifest so that historical artifacts do not generate artificial drift errors. Material release truth comes from `generation_jobs.release_at`.

Admin primary UI is Traditional Chinese while exact engineering identifiers and version numbers remain unchanged where useful. A dedicated 訂閱與營收 page shows current subscription lifecycle state, event-derived time-range trends and authoritative funnels, plus a pseudonymized subscription table with lifecycle drill-down. Internal-test children are excluded from paid, conversion, churn, and revenue metrics. Periods before lifecycle instrumentation are shown as unavailable evidence, not inferred history.

The conversion-funnel UI must render the seven-stage first-time acquisition funnel from Section 168 and must present Magic Link account binding separately as a secondary engagement/account-access metric. It must not count missing `auth_complete` as acquisition drop-off. Existing-parent/additional-child activity remains a separate branch and is excluded from first-time acquisition conversion.

During a rollout window that contains events from older funnel definitions and the current trusted pre-auth lifecycle, the UI must not present impossible greater-than-100% step conversion as if it were a clean cohort measurement; mixed-definition history should be identified or treated as non-comparable for that transition.

Engine Inspector displays the active engine specification as green 規格已全面生效. The active runtime specification is declared by `CURRENT_ENGINE_MANIFEST` (Release ID, Engine, Schema, Prompt, Quality Profile, Worker, and PDF Renderer).

---

# 173. Manual Recovery

The online-materials runbook is `docs/operations/online-materials.md`, with service/operator-only queries in `docs/operations/material-learning-signals.sql`. Preserve drafts and immutable submissions during recovery; inspect uncertain RPC outcomes before repeating actions. Observe PDF queue state and actual scheduler steps without treating configured cron intervals as a delivery SLA. Initial monitoring uses existing workflow failures and targeted inspection, with no repeated no-change messages or new external notification service.

Operator needs the ability to:

* retry failed generation;
* cancel a stuck job;
* regenerate a bad packet;
* inspect relevant input state;
* fix mistaken profile state;
* adjust next-generation schedule.

---

# 174. Material Quality Review During Beta

For the first users, manual spot checks are encouraged.

The early 100-child cap exists partly to keep this operationally possible.

---

# 175. Repository Structure

Recommended initial structure:

```text
/
├── SPEC.md
├── README.md
├── AGENTS.md
│
├── apps/
│   └── web/
│       ├── src/
│       └── ...
│
├── generator/
│   ├── prompts/
│   │   └── weekly-material.md
│   ├── curriculum/
│   │   ├── vocab-master.*
│   │   ├── grammar-master.*
│   │   └── school-syllabus.*
│   ├── schemas/
│   ├── validators/
│   └── ...
│
├── pdf/
│   ├── templates/
│   ├── styles/
│   └── ...
│
├── supabase/
│   ├── migrations/
│   └── functions/
│
├── docs/
│   └── eng-tutor-upstream.md
│
└── .github/
    └── workflows/
```

Exact implementation can evolve.

---

# 176. `SPEC.md` Must Remain Self-Contained

Supporting documentation may exist for implementation detail.

However, critical product behavior must remain discoverable here.

Do not repeat the previous failure mode:

> reduce SPEC.md to ten paragraphs and hide the actual product inside scattered docs.

---

# 177. Suggested Supporting Docs

Optional future elaboration:

```text
docs/architecture.md
docs/data-model.md
docs/generation-workflow.md
docs/product-rules.md
docs/eng-tutor-upstream.md
docs/operations.md
```

These documents elaborate.

They do not replace the canonical decisions above.

---

# 178. CI / Deployment

GitHub Actions may handle:

* lint;
* tests;
* type checking;
* frontend build;
* migration validation;
* deployment to Cloudflare Workers Static Assets.

MVP lesson generation remains orchestrated separately.

Generation releases use the central desired manifest in packages/generator/src/engine-version.ts, distinct from the verified production active contract. Verify compatibility across bundle, authors, claim/submit RPCs, schema validators, publishers, Finisher and renderer before activation. Behavior tests must prove target-schema acceptance, mismatched-contract rejection and supported historical/in-flight compatibility. Deploy compatible consumers before switching new claims; preserve immutable attempt contracts. Record artifact hashes, deployed identities and fresh production evidence. Missing checks mean incomplete delivery. Follow docs/production-release-policy.md and perform its checks manually where automation is absent.

---

# 179. Testing Requirements

At minimum test:

* authentication ownership;
* RLS;
* parent with multiple children;
* no sibling state leakage;
* job idempotency;
* generation eligibility;
* fixed-term billing state;
* 100-child capacity enforcement;
* billing webhook idempotency;
* private file access;
* feedback ownership;
* profile edit behavior;
* historical packet immutability;
* landing-first onboarding starts with child data rather than an Email gate;
* pre-auth onboarding data is not directly readable through public client roles;
* service-only prepare/activation privileges and the rule that trusted Auth dispatch succeeds before activation;
* a pre-existing Auth account receives no pre-auth child mutation;
* retry after an uncertain activation does not reclassify or duplicate the child, subscription, waitlist state, generation job, or authoritative funnel events;
* first-time activation creates exactly one owned child/profile, preserves the account-existence snapshot, and reuses the existing child insert/capacity/beta/subscription/Week 1 pipeline;
* capacity-full first-time activation produces the truthful waitlist state and no initial generation job;
* onboarding handoff token expiry, token hashing, authenticated-Email binding, cross-browser completion, and idempotent retry;
* Magic Link finalization of a pre-provisioned first child returns the same child and does not recreate acquisition events;
* returning-account first-child finalization and explicit additional-child confirm/discard behavior;
* anonymous responses do not disclose whether an Auth account already existed;
* release-time email eligibility, retry bounds, atomic concurrent claims, and provider idempotency;
* invalid, expired, revoked, cross-child, cross-week, and unreleased scoped material access;
* equivalent scoped authorization for both private PDF artifacts without weakening normal Dashboard RLS;
* authored duration metadata cannot bypass deterministic workload normalization, including a regression where a 200-minute target is represented by roughly one hour of actual work;
* Finisher rejects package grade or grade-stage metadata that differs from the immutable claim snapshot.

---

# 180. Generator Validation Requirements

Automated or semi-automated validation should eventually check:

* required sections exist;
* no student answers leak into Student PDF;
* answer key covers all answerable questions;
* declared core vocabulary count reasonable;
* vocabulary appears in expected places;
* semantic review finds no material hidden-vocabulary burden for the learner; deterministic 2000-word membership is not a publish gate;
* package `metadata.grade` and `metadata.gradeStage` exactly match the immutable claimed child snapshot;
* grammar focus matches selected topic;
* PDF renders successfully;
* Homework exists;
* material metadata exists.
* schema 2.3.0 grounding exists and is not nullable;
* source, fact, and claim IDs are unique and fully referenced;
* claim locations resolve to allowed canonical authored-prose fields and contain the exact claim text;
* `temporalMode` is explicit, and `current` sources have publication dates plus independent passed topic-aware freshness evidence;
* current-event review distinguishes event dates from publication dates, rejects stale/undated required sources and unsupported recency, and never uses one universal age cutoff;
* provenance timestamps are causal: `publishedAt`, when present, is not later than `accessedAt`, and neither source access nor publication is later than `researchedAt`;
* required grounding accuracy and copyright critical checks pass.
* semantic grounding accuracy verifies exact named-entity/version/mode capability and control-flow bindings, rejecting feature/mode fusion and unsupported composite attribution even when the sources are broadly topical.
* Prompt 2.9+ normal assessment/application/comprehension items have per-item CAP assessment plans; relevant authoritative precedent retrieval cannot be silently skipped, while `anchor`, `blend`, and `calibration` modes may legitimately produce different structures.
* package-level CAP precedent refs equal the union of per-item refs and resolve only to the authoritative non-holdout runtime bundle.
* CAP language difficulty and cognitive depth are validated independently; simplifying English must not silently erase planned reasoning.
* the Critic reviews potential copying and shallow assessment flagged by CAP diagnostics.
* a focused cross-stage lexical/grammar quality audit rejects exact high-confidence bare bilingual lookup and isolated dictionary-definition patterns in retrieval, homework, and all other student-facing assessment stages without requiring CAP precedent plans for ordinary contextual retrieval.

---

# 181. Personalization Validation

Week N generation should demonstrably use relevant current state.

Tests should verify that changing:

* interest;
* difficulty feedback;
* grammar mistake;
* school progress

can alter appropriate future output.

---

# 182. Privacy Testing

Test explicitly that:

* Parent A cannot query Parent B's child;
* siblings do not share learning progress;
* unsigned public PDF URLs do not work;
* service-role credentials never appear in frontend bundles;
* `anon` and normal authenticated browser roles cannot select the private pending-onboarding table directly;
* a pending onboarding cannot be finalized by a different authenticated Email account;
* successful finalization scrubs the pre-auth Email and child-draft payload while preserving only the minimum opaque idempotency record;
* public research-query construction receives generalized topic terms only and cannot receive child/parent identity, child/job IDs, school, grade/level, textbook state, feedback, mistakes, history, profile prose, or private notes.

---

# 183. MVP Non-Goals

Do NOT add the following without an explicit later decision:

* native iOS app;
* native Android app;
* student social network;
* public student profiles;
* chatroom;
* live tutor marketplace;
* real-time AI tutor chat;
* built-in general-purpose chatbot;
* video lessons;
* livestream classes;
* streaks;
* points;
* badges;
* leaderboards;
* referral program;
* sibling discount;
* family bundle;
* teacher dashboard;
* school dashboard;
* school SIS integration;
* automatic grading from photographed worksheets;
* full online placement exam;
* automatic `eng-tutor` synchronization;
* real-time regeneration after each profile edit;
* huge analytics dashboard;
* multiple payment providers at launch;
* monthly progress report at MVP;
* LINE bot at MVP.

---

# 184. Explicit Product Simplicity Rule

When considering a feature, ask:

> **Does this materially improve the loop between the child's current state and next week's paper material?**

If not:

> it is probably not MVP.

---

# 185. MVP Milestone 1: Foundation

Build:

* repository structure;
* frontend shell;
* Supabase connection;
* Auth;
* parents;
* parent_line_bindings;
* students;
* RLS.

Success:

> one parent can create and safely manage multiple children.

---

# 186. MVP Milestone 2: Child Memory

Build:

* profile;
* preferences;
* context notes;
* basic learning state;
* editable child page.

Success:

> parent can continuously update who the child currently is.

---

# 187. MVP Milestone 3: Generation Core

Build:

* generation job model;
* generation context builder;
* production prompt;
* curriculum data;
* Student source;
* Parent Answer source.

Success:

> one job creates one valid personalized weekly package.

---

# 188. MVP Milestone 4: PDF

Build:

* deterministic Student PDF;
* deterministic Parent Answer PDF;
* private storage;
* authenticated download.

Success:

> parent can print both files reliably.

---

# 189. MVP Milestone 5: Feedback Loop

Build:

* quick feedback;
* extended feedback;
* memory update;
* next-week personalization.

Success:

> Week 2 visibly reflects Week 1 feedback.

---

# 190. MVP Milestone 6: Billing

Build:

* NewebPay checkout;
* subscription metadata;
* webhook;
* child entitlement;
* verified per-period payments;
* standard pricing.

Success:

> subscription state controls future generation correctly.

---

# 191. MVP Milestone 7: Public Launch Surface

Build:

* landing page;
* product explanation;
* founder section;
* AI-learning explanation;
* paper-first explanation;
* pricing;
* real capacity counter;
* free first-packet CTA;
* waitlist state.

Success:

> an unfamiliar parent can understand and start without manual explanation.

---

# 192. Definition of Done: Account

A first-time parent can:

1. open the website;
2. start and complete the first child's learning questionnaire before authentication;
3. enter the parent Email only after the child questionnaire is complete;
4. have a successful trusted Magic Link dispatch starts first-child provisioning without requiring a Magic Link click;
5. leave the website while an eligible first child's Week 1 job is already queued, or see the truthful waitlist state when capacity is full;
6. later authenticate through the Magic Link and land directly in the same already-provisioned child without retyping the questionnaire or creating a duplicate;
7. create Child B through the authenticated child-creation path;
8. edit both children;
9. never see cross-child or cross-family state contamination.

A pre-existing Auth account receives no pre-auth child mutation. An existing parent can still authenticate directly without filling a new child questionnaire, and landing-origin additional-child creation requires explicit confirmation when an active child already exists.

---

# 193. Definition of Done: First Material

For an eligible child, first-time Email submission can create the canonical child and initial generation job before browser authentication after trusted Auth dispatch succeeds. Magic Link click is not a prerequisite for Week 1 authoring eligibility. Capacity-full children instead enter the authoritative waitlist and must not receive an initial job until legitimately released.

For an eligible child, Week 1 is complete only when:

1. the profile exists;
2. one explicit, idempotent Week 1 generation job exists;
3. the transactional Week 1 wake outbox exists without exposing learner data to GitHub;
4. the job is claimed by the dedicated Week 1 author or, if that path did not acquire it, by an allowed normal production author fallback without stealing a live lease;
5. the current production-authoring bundle and immutable child/context snapshot are read;
6. research, planning, authoring, Critic review, targeted repair, and pre-submit validation complete under the current production contract;
7. one immutable curriculum submission is durably stored and read-after-write verified;
8. that first-packet submission enters the shared curriculum-submission queue and is claimed exclusively by the Week 1 Fast Publisher, with atomic claims, lease renewal, stale-lease recovery, and deterministic artifacts;
9. the Fast Publisher performs objective package/identity integrity validation, deterministic Student and Parent PDF rendering, and PDF-pair inspection without running a second semantic Finisher audit;
10. both PDFs are stored privately at canonical job-bound paths;
11. material, job, submission, and publication state complete atomically and idempotently, with actual Week 1 release set to successful publication time;
12. the parent can see only truthful sanitized progress (`received`, `queued`, `authoring`, `publishing`, `ready`) and can download after release/account authorization;
13. Week 2 is scheduled from actual Week 1 release plus seven days and returns to the normal Week 2+ Finisher lifecycle;
14. metadata records generation, prompt, renderer, worker, and publication-path versions;
15. canonical grounding records source-to-fact-to-claim-to-reading-prose provenance;
16. fast-moving interests actively inspect recent developments and prefer a strong current angle when it improves the target, while preserving a defensible evergreen fallback;
17. current grounding has valid publication metadata and independent topic-aware freshness evidence without relaxing pedagogy, privacy, provenance, copyright, semantic lexical review, or workload requirements;
18. the truthful deterministic workload estimate remains within the current authoring quality contract or has an allowed evidence-backed exception.

Week 1 speed must come from wake-up and publication routing, never from skipping Author/Critic work, fabricating progress, weakening privacy, or publishing structurally corrupt artifacts.

**Golden Week-1 Instant Library DoD:** When `week1_delivery_mode = 'golden_instant'` and an active template matches in `private_generation.golden_week1_templates`, steps 3–10 are satisfied by pre-validated, pre-rendered template artifacts + two-stage routing (ultra-cheap non-PII LLM classification among multiple active candidates or zero-cost deterministic `topic_tags` / `interest_cluster` fallback) + atomic idempotent materialization (recording canonical observations and weekly snapshots and setting `release_at = now()` so `worker_read_week1_progress_token` immediately reports `ready: true`), while preserving all existing privacy, entitlement, and Week 2 continuity invariants.

---

# 194. Definition of Done: Feedback Personalization

After Week 1:

1. student submits an immutable packet, including partial completion;
2. parent feedback is optional and skip creates no feedback record;
3. the owner explicitly requests the next packet under entitlement and quota;
4. the claim freezes bounded student evidence and any available parent feedback;
5. incorrect and answered ungraded items retain private evidence; correct items are aggregated and unanswered items are not wrong;
6. unknown skill attribution remains unknown and open answers are not automatically incorrect;
7. the next packet explains relevant adjustments;
8. historical paper-feedback-only and no-evidence inputs remain compatible.

---

# 195. Definition of Done: Billing Isolation

If Parent A has:

```text
Child A active
Child B canceled
```

then:

* Child A continues generating;
* Child B stops generating when entitlement ends;
* histories remain independent.

For either monthly or annual checkout, the browser chooses only a semantic plan. The backend maps that plan to an immutable plan version, and a verified webhook must validate the price, currency, amount, and billing interval before granting entitlement.

---

# 196. Definition of Done: Fixed-Term Payments

Show the complete price, charge dates and service start before payment. Bind renewal consent to the previous order and expiry. Suppress reminders after repurchase or opt-out. A verified payment grants only its paid service period. No fourth monthly charge, automatic renewal, duplicated transaction, or cross-child access is possible. Reconcile pending payments and confirmed terminations, deduplicate refunds, preserve historical access and honor the original order price.

---

# 197. Definition of Done: Capacity & First-Packet Trial

* An admitted new child can receive one complete first packet without a card, even if production starts more than 14 days after registration.
* The second and later new packets require active, unexpired paid entitlement at both request RPCs, insertion and execution. Beta subscription rows and historical pilot admissions do not authorize new follow-ups.
* Subscription lapse, pause or cancellation stops future new follow-ups; existing materials, submissions and optional feedback remain accessible to their owner.
* Already accepted pre-cutover work completes under a protected job-ID snapshot; corrective replacements remain supported.
* Repeated login/profile edits do not reset the trial. Owner boundaries, sibling isolation, idempotency and monthly quota hold.
* Internal tests retain their exemption and do not consume paid metrics, public capacity.
* 100 children is an operational capacity limit only. New applicants wait when full, released reservations remain counted, and existing paid customers can continue/reactivate under existing continuity safeguards.
* Public copy, dashboard, billing, Terms and authoritative enrollment state all describe first-week-only free experience; no recurring free-pilot claims remain.
* Counts are authentic and never artificially clamped. No trial automatically creates a paid subscription or charges a card.

---

# 198. Definition of Done: Security

The beta is not ready until:

* RLS is enabled and tested;
* private PDFs are actually private;
* one family cannot read another family's state;
* service-role keys are server-only;
* real child data is absent from Git;
* pre-auth onboarding drafts are private, short-lived, token-hash protected, and scrubbed after successful provisioning/binding;
* service-only prepare and activation functions are not executable by `anon` or normal `authenticated` browser roles;
* the anonymous browser cannot assert successful Auth dispatch or directly invoke trusted activation;
* pre-existing Auth accounts receive no pre-auth child mutation, including across uncertain retry;
* account existence is never revealed to the anonymous browser; the public onboarding response remains generic;
* redirect origins are allowlisted and child/profile fields or parent Email never appear in the Magic Link redirect URL;
* trusted first-time activation creates child ownership only for the Auth user resolved from the prepared Email and reuses canonical capacity/subscription/job triggers rather than bypassing them;
* authenticated Magic Link finalization requires the matching Email, returns the same pre-provisioned child idempotently, and rejects mismatched/reused invalid handoffs;
* the callback removes the opaque onboarding token from the visible URL after successful binding.

---

# 199. Definition of Done: Generation Reliability

The operator can:

* see pending work and failures;
* identify child/job by opaque ID;
* retry safely without duplicate material;
* inspect version metadata and immutable attempt history;
* distinguish Week 1 Fast Lane authoring/publication from the normal Week 2+ pipeline;
* verify that the shared curriculum-submission queue routes Week 1 exclusively to the Fast Publisher and Week 2+ to the normal Finisher, with strict single-processor lease guarantees;
* inspect wake/publish outbox state without exposing private learner payloads in GitHub events;
* distinguish the current pipeline stage from historical attempts;
* inspect exact objective publication-integrity failures with structured stage diagnostics for Week 1, and exact normal Finisher rejection rules for Week 2+;
* identify any production engine-version drift;
* identify `delivered_with_quality_override` without treating it as a quality pass;
* verify identical pre-submit and Week 2+ Finisher decisions on the same package and claim, including a forged duration, a valid workload exception and a non-blocking pedagogical warning (Section 205);
* verify package grade and grade-stage identity against the immutable claim snapshot before rendering;
* verify that one normal Finisher invocation drains eligible submissions in bounded claim batches until the queue is empty, while a technical failure is attempted at most once by that drain invocation and remains retryable by a later invocation;
* explain from immutable planning/quality evidence why a fast-moving interest selected a current development or a principled evergreen fallback, without exposing that machinery in Student or Parent PDFs.

Week 1 dispatch failure is recoverable because the durable job/submission and retryable outboxes remain authoritative. Duplicate wake or repository-dispatch events must not duplicate claims, artifacts, materials, or Week 2 scheduling.

---

# 200. Definition of Done: Learning Method

A new parent can find a clear guide explaining:

* how the child should read;
* how to mark unknown words;
* how to use a notebook;
* how to review wrong answers;
* how to use AI correctly;
* how the parent should provide feedback.

---

# 201. Post-100 Capacity Review

Reaching 100 operational service children triggers a deliberate review before increasing capacity. Review generation latency, worker and publisher reliability, quality, API/rendering/storage costs, support workload, paid conversion, retention and learner progression. This is independent of the first-packet trial; the retired global free pilot cannot resume.

---

# 202. Future Infrastructure

Possible post-validation worker:

```text
Scheduler
↓
Supabase generation_jobs
↓
API worker
↓
LLM
↓
validator
↓
PDF renderer
↓
Supabase Storage
```

The architecture should allow migration without rewriting the parent product.

---

# 203. Future Product Possibilities

After validation, possible features include:

* monthly progress reports;
* exam review packs;
* winter / summer packs;
* sibling discount;
* LINE notifications;
* Google login;
* short placement assessment;
* richer mastery modeling;
* automatic mistake-photo analysis;
* parent progress charts.

None are prerequisites for MVP.

---

# 204. Agent Instructions

Any coding agent entering the repository must:

1. Read `SPEC.md`.
2. Treat it as the product contract.
3. Inspect existing code before major architecture changes.
4. For curriculum or generator changes, check `docs/eng-tutor-upstream.md`.
5. When useful, inspect the latest relevant files in `egger-meow/eng-tutor`.
6. Never create runtime dependency on `eng-tutor`.
7. Never commit real child data.
8. Preserve parent ownership boundaries.
9. Preserve one-child-one-subscription semantics.
10. Preserve web-primary interactive learning with printable paper preserved (Section 8).
11. Preserve feedback-driven personalization (combining automatic answer evidence, direct learner reflection, and optional parent context notes).
12. Preserve explicit generation jobs.
13. Preserve compact historical memory.
14. Preserve generation versioning.
15. Avoid adding non-goal features without explicit instruction.

---

# 205. Curriculum Agent Instructions

For weekly-material work specifically:

**Week 1 publication exception:** every first canonical packet preserves the full Author/Critic/targeted-repair authoring contract, but after immutable submission it is published only by the Week 1 Fast Publisher. The Fast Publisher owns objective structure/identity/render/storage/completion integrity and must not run the normal independent Finisher semantic audit. References below to the deterministic Finisher describe the normal Week 2+ publication lifecycle unless a rule explicitly states that the same objective integrity check is shared by the Week 1 Fast Publisher.

**Golden Week-1 Instant Library rule:** Golden Week-1 library templates (`private_generation.golden_week1_templates`) are an unbounded expandable pool; each template must itself be authored and validated under the full production curriculum contract before activation via `worker_upsert_golden_week1_template`, and Week 2+ authoring always runs the full 1-to-1 personalized Author/Critic/Finisher pipeline reading Week 1's recorded observations and snapshots.

For instant Week 1, rank each article revision once by grade, level and interests. Within that article select the active pre-rendered edition for the requested weekly minutes, falling back to the closest available estimated workload. Never add a model call or render on the onboarding path. Each edition requires separate review before activation.

1. Do not generate a generic worksheet.
2. Read production curriculum rules.
3. Read child level and state.
4. Read compact previous-week history.
5. Read recent feedback.
6. Avoid theme repetition.
7. Choose meaningful vocabulary.
8. Keep hidden vocabulary difficulty controlled through learner-aware author/critic judgment; do not use fixed word-list membership or finite morphology rules as publication gates.
9. Use natural language.
10. Include CAP-style reading thinking.
11. Explain grammar for self-study.
12. Include retrieval practice.
13. Produce Student and Parent outputs separately.
14. Record why this week differs from the previous week.
15. After the single batch claim, explore evidence-backed questions tied to specific public interests, including artists, groups, works, and fictional characters; use screened public entities and questions without private learner data. Follow the shared interest-exploration policy. Choose angle and information structure together after setting the learning target, and classify time sensitivity by question.
16. Require real grounding for every new production 2.3.0 primary reading; never use null or N/A.
17. Bind every factual claim to exact canonical lesson prose. For current material, require valid publication dates, distinguish event and publication timing, and independently verify topic-aware freshness; reject stale evidence, unsupported recency, rumor, prediction, speculation, and social-media hearsay.
18. Synthesize original educational prose; never reproduce protected dialogue, scripts, subtitles, manga text, or excessive plot summaries.
19. Use the immutable profile `weekly_minutes` as `targetMinutes`. Recompute `learningPlan.estimatedMinutes` from represented work, including magazine reading and diagram comprehension.
20. Pre-submit validation and the Week 2+ Finisher apply the same publication checks. Normalized workload must fall within 75%–115% of `targetMinutes` (inclusive, rounded to whole minutes). `BUDGET_UNDERFILLED` and `BUDGET_OVERFILLED` block both unless Rule 25 applies.
21. A subsequent authoring retry uses those findings for surgical repair with useful dependent learning work or removal of redundancy; validation then normalizes, recomputes, and audits again. Never falsify duration metadata, copy `targetMinutes` into `estimatedMinutes`, pad with filler, or delete required stages.
22. Prefer a strong, reliable, age-appropriate, lexically feasible current angle only when it serves the learning target equally well or better. Do not force current; preserve an explainable evergreen fallback when recent candidates are weak, unsafe, too complex, factually thin, copyright-dependent, or pedagogically inferior.
23. Current selection never relaxes source quality, factual density, original synthesis, semantic lexical appropriateness, grammar, CAP relevance, answer entailment, workload, copyright, or personalization review.
24. Repair freshness, temporal selection, source adequacy, factual support, and their dependent prose fragments surgically; preserve valid unrelated content, immutable attempts, retry semantics, and the applicable Claim/Submit/publication boundary (Week 1 Fast Publisher for the first packet; normal Finisher for Week 2+).
25. A passing `workload-budget-exception` with specific learner-benefit evidence allows 65%–125% inclusive. No exception or retry override may exceed those bounds.
26. Under Prompt 2.9+, normal assessment/application/comprehension authoring is precedent-first: retrieve 1–5 relevant authoritative non-holdout CAP references before writing the item, then anchor, blend, or calibrate a novel design that meets or exceeds the CAP quality floor without requiring structural imitation.
27. Keep language difficulty independent from cognitive depth. A1/A2 surface language may still carry D2/D3 reasoning when that serves the learner.
28. Record per-item CAP design provenance internally, never in Student/Parent PDFs; intentional vocabulary/grammar retrieval is allowed only when explicitly planned as retrieval and supplied with meaningful semantic or sentence context. `intentionalRecall: true` never exempts bare bilingual lookup or isolated dictionary-definition questions.
29. Block objective CAP authority, provenance, required plan, reference and evidence errors. The Critic reviews relevance, retrieval intent, copying, ambiguity, distractors, depth and repetition. Resolve explicit critical findings before submission.
30. Enforce the Schema 3.0 reading length against the normalized reading blocks independently of workload. Adaptive missions have no additional practice-question quota. Treat heuristic counts, style, difficulty, answer distribution and missing review labels as advisory.
31. Grounding review for named products, organizations, models, versions, modes, features, APIs, policies, mechanisms, and similar scoped entities must verify the exact relationship `entity/version/mode -> capability/behavior -> control flow/condition/limit/qualifier`. Reject semantic feature fusion or compositional attribution; do not implement product-specific deterministic keyword rules as a substitute for Critic judgment.
32. Keep the active prompt suite concise. Replace obsolete guidance in the next version and preserve historical bundles separately for existing claims.


---

# 206. Core Architectural Summary

```text
                 eng-tutor
              R&D upstream
                   │
            reviewed improvements
                   │
                   ▼
         Production GitHub repo
     rules / prompts / curriculum / web
                   │
       ┌───────────┴───────────┐
       │                       │
       ▼                       ▼
Cloudflare Worker         Interchangeable Authors
Static Assets frontend    (Local Codex / Desktop / Agent / ChatGPT)
       │                       │
       └───────────┬───────────┘
                   ▼
                 Supabase
      Auth / child memory / feedback
      jobs / submissions / materials
                    │
         ┌──────────┴──────────┐
         ▼                     ▼
   Fast Publisher      Normal Finisher
(Week 1 only)         (Week 2+)
 objective integrity   full deterministic path
   render / inspect      render / inspect
 Storage / completion  Storage / completion
```

Week 1 and Week 2+ share explicit jobs, immutable submissions, private storage, and deterministic artifacts across one curriculum-submission queue. The Week 1 Fast Publisher exclusively claims first-packet submissions and recovers its stale publication leases. The normal Finisher claims Week 2+ submissions. Atomic claim and completion checks prevent duplicate processing; Week 1 receives objective integrity validation after Author/Critic without a second semantic publication gate.

---

# 207. Core Business Summary

```text
Parent account
↓
one or more children
↓
each child has independent entitlement & learning history
```

First-packet trial:

```text
One complete free first packet per child, no card
↓
Optional parent feedback and submitted work retained
↓
Active paid subscription + explicit request for second and later packets
↓
Up to four packets per service month under the existing quota
```

The 100-child cap is operational only. The global free pilot is permanently retired; pre-cutover accepted job IDs remain protected.

Pricing per child

* NT$299 per month for three payments (NT$897 total)
* NT$2,190 for one year, paid once

Both stop automatically. Continued use requires a new purchase. Parent reminders at D−7, D−1, D0 and D+7 use Taipei dates and private LINE or email.

Early service capacity:

```text
100 active children maximum (operational occupancy)
↓
Capacity reached
↓
Pause new enrollment (applicants enter waitlist)
↓
Upgrade system
↓
Open next cohort later
```

---

# 208. Core Learning Summary

```text
Personalized packet
↓
Child reads
↓
Marks unknown words
↓
Answers independently
↓
Checks answer
↓
Finds why mistakes happened
↓
Uses AI when explanation is needed
↓
Records useful learning
↓
Parent observes
↓
Parent gives feedback
↓
Next packet changes
```

---

# 209. Brand Summary

紙屬英文 should ultimately communicate:

> **線上讀與答，也能印下來學。**

> **也不是每週叫 AI 隨機出一份題目。**

It is:

> **一套真的會記得孩子、每週重新替他做教材的學習系統。**

And the learning philosophy is:

> **AI 不替孩子思考。AI 幫孩子更會思考。**

---

# 210. Final Product Rule

When uncertain about a product decision, prioritize this loop:

> **了解這個孩子 → 做出更適合他的教材 → 讓他真的動筆學 → 看見他哪裡卡住 → 下一週做得更好。**

Everything else is secondary.
