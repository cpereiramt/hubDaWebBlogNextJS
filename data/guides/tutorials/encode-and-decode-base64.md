---
title: "How to Encode and Decode UTF-8 Base64"
date: '2026-11-29'
summary: "Understand standard and URL-safe Base64 and avoid Unicode decoding errors."
tags: ["Base64","JavaScript"]
lang: en
category: tutorials
draft: false
---

Base64 represents bytes using printable characters. It is useful for ASCII-compatible transport, but is not encryption or compression.

## Encode and decode text

Open the [Base64 Encoder & Decoder](/en/tools/base64-encoder-decoder/), select Encode and Standard, enter `hello` and run. The result should be `aGVsbG8=`. Select Decode and paste the result to recover the text.

## Select the correct alphabet

Standard Base64 uses plus and slash with equals padding when needed. Base64url uses hyphen and underscore and often omits padding. Select URL-safe when your protocol requires that alphabet. The utility accepts canonical padded or unpadded Base64url.

## Troubleshoot errors

Incorrect alphabet, padding, trailing bits or truncated input will be rejected. This utility converts UTF-8 text, not arbitrary binary files. Use binary-safe tools for images or encrypted bytes. Avoid entering credentials on shared devices.

Reference: [RFC 4648](https://www.rfc-editor.org/rfc/rfc4648).
