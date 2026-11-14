# ADR 0013 · Pilot registration and login: invite-only + phone or email + password

> **Status 2026-11-11: decision 1 (invite-only) superseded by [ADR 0029](0029-public-signup-code-with-cap.md)** (public sign-up code with a cap). Decisions 2 to 6 stay in force.

> Language: English (translated 2026-11-03 from the Chinese original).

Date: 2026-11-03. Status: **Accepted** (user confirmed 2026-11-03).
Related: [PRD v0.2](../product/prd-v0.2.md) F01, F12 and open question 2; [ADR 0012](0012-stage1-code-architecture.md); [Stage 1 architecture](../design/platform/architecture.md); [research](../research/china-app-filing-and-notifications.md).

## Context

PRD v0.2 requires that only invited students can register (F12) and left the login method open. In the 2026-11-03 discussion:

- The user thinks that in the long run "more users is better" and worried that invite codes would block users;
- The user agreed to keep invite-only during the pilot;
- The user said phone number or email are both fine for login, and that integrating SMS verification codes is hard, so it is out of the first release.

## Decision

1. **Keep invite-only for the pilot.** Registration requires a valid invite code; codes are single-use, expire, and are stored only as hashes. Whether registration is open is a configuration of the `identity` module (`invite` / `open`), so switching later needs no code change.
2. **Login name: phone number or email, either one.** At registration the student provides one of them as the login name, plus a password. The system normalizes it (phone: strip spaces and the +86 prefix; email: lowercase) and guarantees uniqueness.
3. **No verification codes at all in the first release** (neither SMS nor email). The login name is therefore **unverified**: it is used only to log in, is not treated as real-name identity, and is not used for password recovery.
4. **Forgotten password:** during the pilot an admin generates a single-use, short-lived reset link and hands it to the student; the system sends nothing automatically.
5. **Security requirements:** passwords stored with argon2id; server-side sessions, with cookies HttpOnly, Secure, SameSite=Lax; rate limiting on login and registration; `user_id` comes only from the session (F01).
6. **When verification codes are added later**, add a "verified" flag to the same account; no account migration.

## Why invite-only for the pilot

The invite code is a pilot gate, not a growth strategy:

1. **Compliance:** public generative-AI apps need to be registered with the local Cyberspace Administration, and may need a company entity; whether a small invited test is covered is unverified (marked "to be verified" in the research doc). Open registration means offering the service to the public, which makes the exposure clearer.
2. **The pilot's goal is learning:** with 10–30 people we can find out individually where extraction was wrong and which reminders felt annoying; with many more people that feedback is no longer available.
3. **Cost and privacy stay controlled:** every screenshot calls the model, and screenshots contain pickup codes and third-party information; limit the blast radius until the system has been proven in real use.

## Alternatives

- **Open registration with a cap:** faster growth, but the same compliance issue as open registration. Can be switched on directly once compliance is confirmed.
- **SMS verification code login:** the most familiar for Chinese users and helps with real-name verification later; but it needs an SMS provider and signature and template review (usually requires an entity). The user confirmed it is out of the first release.
- **Email code / magic link:** needs an email-sending service and deliverability handling; deliverability to the mailboxes students commonly use is unverified. Not in the first release.
- **Invite code only as login (no password):** simplest, but a leaked code is a leaked account and the student cannot log in on another device.

## Evidence

User decision on 2026-11-03; compliance facts in the research doc (including "to be verified" items). This ADR ran no new experiment.

## Consequences

- Benefit: no dependency on SMS or email services, so S1 can be implemented immediately; students use the phone number or email they are used to.
- Cost: the login name is unverified, so someone might enter a number or email that is not theirs; password recovery needs manual admin handling.
- New obligations: a command-line tool for admins to generate invite codes and reset links; revisit this ADR (verification codes and real-name requirements) before opening to the public.

## Validation / Revisit

- S1 acceptance: invite registration, phone and email login names, rate limiting on wrong passwords, reset links valid once only, two-user isolation tests.
- Revisit before opening registration to the public, or once the compliance advice is in.
