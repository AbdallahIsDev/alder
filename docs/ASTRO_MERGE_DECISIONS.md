# Astro merge decisions

One-line reasons for ambiguous choices made during the astro-merge-prep merge. Newest last.

- Unused-copy gate not ported to the Astro prebuild (dynamic copy consumption false-fails; missing/unknown/empty schema gates + checkClient retained).
- Assets remap applied to config-driven image paths only in getSite(); template-fixed component paths are not remapped (no current client uses a non-empty map, and the legacy html-wide string replace has no Astro equivalent).
- Origin/main merged into astro-merge-prep was already up to date (astro branch descends from main HEAD), so no conflict resolution was needed.
- No open PR named audit-fixes-backend existed at merge time (gh pr list empty), so nothing was excluded from the main merge by that rule.
- FAQ has no page of its own: production 301s /faq to /#faq and nav links there, so the sitemap never lists /faq/ even when pages.faq.on (sitemaps list only final 200 URLs).
