---
title: "How to Convert Unix Timestamps Without Unit Errors"
date: '2026-11-29'
summary: "Convert epoch seconds and milliseconds to UTC and an explicit IANA time zone."
tags: ["Unix","JavaScript","Time zones"]
lang: en
category: tutorials
draft: false
---

Unix timestamps represent time relative to 1970-01-01T00:00:00Z. Many APIs return seconds while JavaScript Date expects milliseconds.

## Convert a timestamp

Open the [Unix Timestamp Converter](/en/tools/unix-timestamp-converter/), select Unix seconds and enter `1700000000`. The UTC result should be `2023-11-14T22:13:20.000Z`. Choose milliseconds and enter `1700000000000` to represent the same instant.

Use an IANA time zone such as America/Cuiaba or Europe/London to view local time. The epoch value does not change.

## Convert a date back to Unix

Choose ISO 8601 and enter `2024-01-01T12:00:00-04:00`. The output contains both epoch units and UTC. A local date without an offset is ambiguous, so this tool rejects it.

## Troubleshoot

Verify the API's documented unit rather than guessing from digit count. Negative timestamps can represent dates before the epoch. Leap seconds are not supported; local formatting depends on the browser's time zone data.

References: [MDN Date](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date) and [Intl.DateTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat).
