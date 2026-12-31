-- Describe the optional Meta Pixel (consent-based) in the Privacy Policy.
-- Each sentence is replaced only if still unchanged, so admin edits are kept.
UPDATE "site_pages" SET "body" = replace("body", 'We do not use third-party advertising or tracking pixels.', 'If you accept advertising cookies on our cookie banner, the Meta (Facebook) Pixel also tells Meta which pages and books you viewed, and when you add to cart, check out, buy or sign up (see section 8).'), "updated_at" = now()
WHERE "slug" = 'privacy' AND position('We do not use third-party advertising or tracking pixels.' in "body") > 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", '- **Our email provider**, which delivers account, order and notification emails.', '- **Our email provider**, which delivers account, order and notification emails.
- **Meta Platforms (Facebook and Instagram)**, only if you accept advertising cookies: the Meta Pixel sends Meta the pages and books you view and events such as purchases (order value, book identifiers and an order reference, never your name, email, phone or payment details), together with technical data such as your IP address and browser. Meta uses this to measure and improve our adverts, under its own privacy policy.'), "updated_at" = now()
WHERE "slug" = 'privacy' AND position('- **Our email provider**, which delivers account, order and notification emails.' in "body") > 0 AND position('Meta Platforms (Facebook' in "body") = 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", 'The online reader also saves your theme and font size in your browser so they stay as you like them. We do not use advertising cookies or third-party analytics cookies.', 'The online reader also saves your theme and font size in your browser so they stay as you like them. Advertising cookies are used only if you press "Accept" on our cookie banner; we never load them on your library, account, download or reading pages. You can change your choice at any time with "Cookie settings" at the bottom of every page. We do not use any other third-party analytics cookies.'), "updated_at" = now()
WHERE "slug" = 'privacy' AND position('The online reader also saves your theme and font size in your browser so they stay as you like them. We do not use advertising cookies or third-party analytics cookies.' in "body") > 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", '| Campaign | Records which advertisement or link brought you to us | 30 days |', '| Campaign | Records which advertisement or link brought you to us | 30 days |
| Cookie choice | Remembers whether you accepted or declined advertising cookies | 12 months |
| Meta Pixel (only if you accept) | Set by Meta to measure our Facebook and Instagram adverts | Up to 90 days, under Meta''s policy |'), "updated_at" = now()
WHERE "slug" = 'privacy' AND position('| Campaign | Records which advertisement or link brought you to us | 30 days |' in "body") > 0 AND position('| Cookie choice |' in "body") = 0;
