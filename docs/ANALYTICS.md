# Private analytics pipeline (phase 1)

## Architecture decision

Collect GA4 and Search Console aggregates in a separate workflow after a successful master CD run, daily at 07:00 UTC (03:00 Cuiaba), and manually. Never block publication, use AWS credentials, publish metrics to public S3, commit metrics to the public repository, upload public Actions artifacts or print response bodies. No new package dependencies. Node 22 fetch, crypto and node:test. The workflow is disabled unless METRICS_ENABLED is explicitly true.

## Owner setup (not performed by this PR)

1. Create a private Google Cloud project/service account dedicated to Hub da Web analytics. Enable Google Analytics Data API, Search Console API and Google Sheets API. If permitted by your organization, create a JSON service account key and store its entire JSON in GitHub repository secret GOOGLE_ANALYTICS_CREDENTIALS. Never paste into chat, issue, code or logs. Rotate/revoke if exposed. Prefer keyless Google federation as a future improvement; AWS authentication remains unchanged.
2. Add the service account email as Viewer on the numeric GA4 property (Admin > Property access management). Use the numeric property ID, not G- measurement ID.
3. Grant read access to the verified Hub da Web Search Console property to the service account. Verify restricted access permits Search Analytics; use only the required read access.
4. Create a private Google spreadsheet, tab named Snapshots, and share only with the service account as editor and the owner. Do not enable public link sharing. Add row 1: snapshot_utc, run_id, source, report, start_date, end_date, dimension, metric, value.
5. Under repository Settings > Secrets and variables > Actions, set secret METRICS_SHEET_ID to the ID from the spreadsheet URL. Set variables GA4_PROPERTY_ID (numeric), GSC_SITE_URL (sc-domain:hubdaweb.com.br or exact verified supported URL prefix), METRICS_ENABLED=true only once permissions are confirmed.
6. After merge, run Collect private analytics manually; check the private sheet. No live data or credentials are needed for PR tests.

## Data model and limits

Two rolling windows (7 and 28 inclusive days), end date UTC minus three days to reduce partial data. GSC dates are Pacific time; GA4 dates follow the property timezone. GA4 filters host names to hubdaweb.com.br and www.hubdaweb.com.br. GSC domain properties include subdomains: do not interpret domain totals as GA4 host-filtered equivalents. Prefer exact URL-prefix property if desired. Top 25 page, country, channel and search query rows; these are not exhaustive. Totals queried independently; do not sum active users or average row CTRs. GA4 engagementRate and GSC ctr are fractions; multiply by 100 for percentages. Empty rows are not fabricated. Each snapshot/run ID is retained; use latest snapshot per window when analyzing, do not sum overlapping windows. Repeated runs intentionally append snapshots; no retry of ambiguous append. API errors abort before writing, are redacted and do not affect deploy. Search queries and page paths may contain sensitive information: keep the sheet private and review access. No raw visitor identities, user IDs or query strings from GA4 requested. GSC search queries are still potentially sensitive.

## Verification and learning

Run `node --test tests/analytics/collect.test.cjs`. Tests use generated fixture keys and mocked APIs. Verify real authorization only after configuration. Inspect the collector, explain JWT assertion vs access token, read vs write scopes, windows, metric dimensions, separation from build, and failure handling. Reproduce with fixtures in a laboratory repository. No real analytics connection, spend or monetization claims until measured.

Phase 2: AdSense reporting (verify OAuth requirements), PageSpeed metrics, retention/deduplication policy, weekly summaries and editorial feedback. No extra service subscriptions.

Official docs:
- https://developers.google.com/identity/protocols/oauth2/service-account
- https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport
- https://developers.google.com/webmaster-tools/v1/searchanalytics/query
- https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append
