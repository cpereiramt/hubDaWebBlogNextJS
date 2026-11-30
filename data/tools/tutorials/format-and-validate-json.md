---
title: "How to Format and Validate JSON"
date: '2026-11-29'
summary: "Validate JSON syntax, format a document and understand JavaScript number precision."
tags: ["JSON","JavaScript"]
lang: en
category: tutorials
draft: false
---

JSON represents structured data using objects, arrays, strings, numbers, booleans and null. Object keys and strings need double quotes; comments and trailing commas are invalid.

## Format and validate a document

Open the [JSON Formatter & Validator](/en/tools/json-formatter/), select Format and enter `{"name":"demo","active":true}`. Run the formatter to produce an indented representation. Select Minify to remove unnecessary whitespace, or Validate to check syntax within the supported limits.

## Troubleshoot invalid JSON

Check the error and inspect punctuation. For example, `{"name":"demo",}` is invalid because of the final comma. Remove the comma and validate again. A missing closing bracket or single-quoted key is another common source of errors.

## Understand the limits

JavaScript parsing and serialization are not lossless. Duplicate keys collapse to the last value, large numbers can round and keys can be reordered. Do not use this utility for signed payloads or precision-critical data. Use a suitable lossless parser in your local environment instead. Input size and nesting are bounded.

Reference: [MDN JSON.parse](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse).
