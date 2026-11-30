---
title: 'URL Encoder & Decoder quick guide'
date: '2026-11-30'
lang: 'en'
category: 'tutorials'
tags: ['developer-tools']
summary: 'Encode or decode URL components and form values.'
draft: false
---

## How to use

Select component encoding for a single query parameter value or form encoding for application/x-www-form-urlencoded values. A literal plus is encoded separately from a space. Decode only once unless the protocol explicitly requires multiple layers. Invalid percent escapes produce an error. See [URL Standard](https://url.spec.whatwg.org/).

## Limitations

Component mode is not whole-URL encoding. Form mode uses plus for spaces. Malformed percent escapes are rejected.

[Open the tool](/en/tools/url-encoder-decoder/).
