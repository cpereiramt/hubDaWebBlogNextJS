---
title: 'JWT Decoder quick guide'
date: '2026-11-30'
lang: 'en'
category: 'tutorials'
tags: ['developer-tools']
summary: 'Inspect compact JWT headers and claims locally without verifying signatures.'
draft: false
---

## How to use

Paste a synthetic compact JWT and select Decode. The output shows the header and payload as JSON. A decoded claim is untrusted: only a verifier with the expected algorithm, key, issuer and audience can establish authenticity. Do not paste production tokens. See [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519).

## Limitations

Decoding is not authentication. No signature, issuer, audience or expiration validation. Compact three-part tokens only.

[Open the tool](/en/tools/jwt-decoder/).
