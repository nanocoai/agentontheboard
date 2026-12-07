# Security

## Report a problem

Please report a security problem privately: on this repository's **Security** tab, choose **Report a
vulnerability**. Do not open a public issue or pull request for it.

Say what is affected (the server, the app, the companion, a pack or the spec), how to reproduce it, and what an
attacker could do with it. We aim to answer within a week, and we tell you when a fix is out.

## What counts

For example:

- reading another person's private items through the server (the privacy filter, `spec/docs/privacy.md`);
- signing in as someone else, or keeping access after a sign-in ends (`spec/docs/auth.md`);
- getting a webhook accepted without its secret, or replaying one;
- a content pack that makes the app run code or read files outside the pack;
- a kept sign-in that another app on the same computer or phone can read.

## Versions

Fixes go into the newest version. There are no long-term support versions yet.
