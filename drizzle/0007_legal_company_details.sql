-- Name Ntangi Technologies (Lusaka, Zambia) as the operator and data controller
-- in the Privacy Policy and Terms. Each sentence is replaced only if it is still
-- present unchanged, so other admin edits are kept.
UPDATE "site_pages" SET "body" = replace("body", 'This Privacy Policy explains how Lembavelle ("Lembavelle", "we", "us") collects', 'This Privacy Policy explains how Ntangi Technologies, which owns and operates Lembavelle ("Lembavelle", "we", "us"), collects'), "updated_at" = now()
WHERE "slug" = 'privacy' AND position('This Privacy Policy explains how Lembavelle ("Lembavelle", "we", "us") collects' in "body") > 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", 'Lembavelle is the data controller for the personal data described in this policy.', 'Ntangi Technologies, Lusaka, Zambia, is the data controller for the personal data described in this policy.'), "updated_at" = now()
WHERE "slug" = 'privacy' AND position('Lembavelle is the data controller for the personal data described in this policy.' in "body") > 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", '## 12. Contact us

Questions, requests or complaints about privacy:', '## 12. Contact us

Ntangi Technologies (operator of Lembavelle), Lusaka, Zambia.

Questions, requests or complaints about privacy:'), "updated_at" = now()
WHERE "slug" = 'privacy' AND position('## 12. Contact us

Questions, requests or complaints about privacy:' in "body") > 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", 'operated by Lembavelle ("Lembavelle", "we", "us")', 'operated by Ntangi Technologies of Lusaka, Zambia ("Lembavelle", "we", "us")'), "updated_at" = now()
WHERE "slug" = 'terms' AND position('operated by Lembavelle ("Lembavelle", "we", "us")' in "body") > 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", 'The Lembavelle name, logo, website design and software belong to Lembavelle.', 'The Lembavelle name, logo, website design and software belong to Ntangi Technologies.'), "updated_at" = now()
WHERE "slug" = 'terms' AND position('The Lembavelle name, logo, website design and software belong to Lembavelle.' in "body") > 0;
--> statement-breakpoint
UPDATE "site_pages" SET "body" = replace("body", '## 12. Contact us

Questions about these Terms:', '## 12. Contact us

Ntangi Technologies (operator of Lembavelle), Lusaka, Zambia.

Questions about these Terms:'), "updated_at" = now()
WHERE "slug" = 'terms' AND position('## 12. Contact us

Questions about these Terms:' in "body") > 0;
