# Performance and accessibility

Baseline measurements have not been collected. Compare the same URLs and device profile before and after each change using PageSpeed Insights or Lighthouse. Record LCP, INP and CLS, distinguishing lab measurements from field data; assess the 75th percentile when field data exists. Target LCP <= 2.5 s, INP <= 200 ms and CLS <= 0.1.

Test the English home, Portuguese archive, a legacy article and an English guide when available. Verify keyboard navigation, skip link, menu disclosure, Escape and code copy with keyboard and touch. Check ads and consent flows separately; do not disable monetization to improve a score.

Future work: inspect image dimensions and encoding; measure font and KaTeX costs, JS bundle size, ad layout shifts and third-party scripts; prioritize measured regressions. The current static architecture does not use Next.js server image optimization.
