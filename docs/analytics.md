# Beta analytics

## Destination setup

1. For this deployment use the existing PostHog US Cloud project. The numeric project ID is for navigation only. In Project settings copy the **project token** to POSTHOG_PROJECT_TOKEN, set POSTHOG_REGION=us, and generate an independent random VEYRPATH_ANALYTICS_SECRET of at least 32 bytes in the production secret manager. Keep it stable. Never use a personal API key. Do not paste a browser snippet or install a tag manager. Leave session replay, autocapture, exception capture, surveys, URL enrichment and data forwarding disabled. Set the shortest approved retention period and restrict project access.
2. Production only, after privacy and cost review, enable Web Analytics and Speed Insights in Vercel, then set VEYRPATH_ANALYTICS=1 and rebuild. VERCEL_ENV must be production. Development, preview, CI with VEYRPATH_AUTOMATED_TEST=1 and fixture environments are excluded. Disable with VEYRPATH_ANALYTICS=0 and rebuild. Confirm billing before activation.
3. Use a protected production-like test release with a separate test destination and synthetic identities. Inspect the Network panel and PostHog Activity. Confirm the Vercel scripts only record allowlisted static paths without fragments or queries. Reset pages, dynamic IDs, API paths and OAuth callbacks must not appear. Check DNT and Global Privacy Control. PostHog runs server-side. No browser autocapture or replay SDK is installed. Validate that no email, credentials, tokens, form values, uploaded content or contact information appear. Redact diagnostic captures.
4. In PostHog create a dashboard called Beta health and filter all product insights by environment = production. Use unique users for conversion, not counts of submissions. Set internal/test exclusions before sharing. Confirm deletion and consent obligations before enabling. If local rules require prior opt-in, keep analytics off until consent management is available.

## Event definitions

| Event | Trigger |
| --- | --- |
| landing_viewed | Public landing page mount with an anonymous visit |
| signup_started | Registration page opened anonymously |
| signup_completed | First activation committed, never an email request |
| email_verified | First successful password setup that changes verification state |
| login_completed | New session issued after verification |
| profile_completed | Saved profile contains a name, skills or experience, as on Home |
| resume_uploaded | Successful private PDF persistence |
| onboarding_completed | Home first observes completed profile, resume and analysis checks |
| opportunity_started | Signed-in visit to the opportunity editor |
| job_extraction_completed | Successful extraction response, including cache hits |
| resume_comparison_completed | Valid comparison returned, including an empty ranking |
| match_analysis_completed | New analysis record persisted, including a SKIP result |
| outreach_generated | New saved analysis contains email or DM content |
| gmail_draft_created | First persisted provider draft ID, including successful reconciliation |
| application_tracked | New application insertion, excluding existing records |
| application_status_changed | Committed change from a different status |
| followup_completed | Follow-up transitions to completed |
| ai_request_failed | Extract or generate returns provider-side 502 or 504 |
| quota_reached | Extract or generate rejected with 429 |
| feedback_submitted | Feedback saved, without message or category |

The existing ProductEvent rows keep their once/daily semantics. The shared product recorder feeds usage signals, with separate transaction-confirmed events for other actions. The existing REGISTERED milestone corresponds to first verification. Only completed activations count as signup. A successful workspace response publishes buffered events after commit. The delivery queue is best effort and does not block requests. It is unsuitable for billing. Retries of ordinary repeatable operations can count multiple uses.

PostHog receives opaque HMAC account IDs and a short-lived signed HttpOnly visitor cookie ID linked via $identify on signup or login. The cookie is cleared at transition, logout and session clearing. No raw user or session IDs are sent. Visitor milestones, profile, onboarding and account conversions have deterministic event UUIDs for deduplication. Use unique users as the reporting guardrail. Test account switching, refresh and duplicate registration. Cross-device signup and blocked cookies can leave journeys unlinked.

## Saved insights

- Acquisition funnel over seven days, landing_viewed → signup_started → signup_completed → email_verified → onboarding_completed (automatic session on activation). Measure login_completed separately for returning accounts. Compare anonymous traffic with Vercel aggregated page views. No UTM strings are collected.
- Activation over 14 days, email_verified → profile_completed → resume_uploaded → match_analysis_completed → onboarding_completed. Also track a manual activation path from login_completed to application_tracked. AI-dependent steps are unavailable while AI is paused.
- Retention cohort starting with email_verified and returning weekly for any of application_tracked, application_status_changed, followup_completed or opportunity_started.
- Adoption trend by unique users covering resume comparison, outreach, draft creation, application tracking and feedback. Gmail remains disabled during initial beta.
- Failure panel for ai_request_failed and quota_reached next to extraction and analysis activity. Cross-check failure rates, true request counts, cached calls, tokens and missing charges against the internal AiUsage ledger. Product events include cache hits and cannot measure provider invoices.
- Review missing events, ingestion errors and unexpected spikes daily in beta. Use a synthetic canary account and avoid free-text event properties. Account deletion removes internal rows. Handle provider-side deletion requests separately using the opaque identifier.

Implementation references include [Vercel Analytics](https://vercel.com/docs/analytics/package), [Speed Insights](https://vercel.com/docs/speed-insights/package), [PostHog Node](https://posthog.com/docs/libraries/node) and [identity resolution](https://posthog.com/docs/product-analytics/identify).
