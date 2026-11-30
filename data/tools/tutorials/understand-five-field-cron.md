---
title: 'Cron Explainer quick guide'
date: '2026-11-30'
lang: 'en'
category: 'tutorials'
tags: ['developer-tools']
summary: 'Inspect numeric five-field cron schedules and their allowed values.'
draft: false
---

## How to use

Enter five numeric fields: minute, hour, day of month, month and day of week. For example, `*/15 9-17 * * 1-5` selects quarter-hour minutes during hours 9 through 17 on weekdays. The tool lists allowed values, not actual execution dates. Day matching and time zones depend on your scheduler. See [crontab manual](https://man7.org/linux/man-pages/man5/crontab.5.html).

## Limitations

Numeric five-field Unix cron only. No seconds, names, macros or next-run prediction. Time zone and daylight saving behavior depend on the scheduler.

[Open the tool](/en/tools/cron-explainer/).
