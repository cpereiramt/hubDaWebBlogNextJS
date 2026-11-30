# Monetization readiness

The repository already includes the AdSense loader and public/ads.txt with matching publisher IDs. No ad account status, revenue, consent configuration, vendor inventory or actual logging/retention settings have been verified.

Before merging the draft privacy policy, the operator must verify and complete the actual data controller identity, contact, purposes, legal bases, data sharing, retention, international transfers, data rights and actual tracking configuration as applicable. Review the bilingual text for accuracy and obtain legal review as appropriate.

## Google AdSense account checklist (manual)

1. Confirm site approval and ads.txt status in AdSense > Sites.
2. In Privacy & messaging, configure and publish a Google-certified consent solution for applicable EEA, UK and Swiss visitors. Google's own CMP is an option. Review applicable US state and Brazilian requirements separately.
3. Review the actual analytics consent configuration and vendor list. Confirm decline and withdrawal behavior, and verify ad and analytics tags honor applicable consent requirements.
4. Test the real consent message and ad placements on desktop/mobile. A privacy notice alone is not a CMP.
5. Review placements for intrusive ads and layout shifts. Measure page RPM, viewability, traffic by geography and page speed; do not artificially generate clicks.

Official references:
- https://support.google.com/adsense/answer/13554116
- https://support.google.com/adsense/answer/7670013
- https://support.google.com/adsense/answer/16053245

Do not invent ad unit IDs, enable new ads automatically or claim legal compliance. Existing ad and analytics scripts are unchanged in this PR.
