# Email password reset for all roles (design)

Task: `TASK-2` · Status: approved · Approved by: user in chat, 2026-12-08 ("Cả nhân viên")

## Intent

Admin or HR who forgets their password has no way back in: the admin-issued code flow only serves role `employee`. The user wants an email reset flow running in parallel with the code flow, for every role including employees.

## Goals, non-goals, anti-goals

- Goal: anyone with an active account can request a reset link by email, open it, set a new password; the admin-issued code flow keeps working.
- Non-goal: letting an Admin issue codes for Admin/HR (email covers them); per-IP rate limiting; MFA.
- Anti-goal: revealing whether an email has an account; a link scanner consuming the one-time link; re-enabling Supabase's public recovery email (it would bypass our eligibility checks).

## Constraints

- Supabase recovery email template stays neutered; our own function sends the email through Resend (same secrets as payslip email).
- Deactivated profiles and employees with status "Đã nghỉ việc" never receive a link.
- This reverses the earlier "admin code only for employees" decision (commit f66c323); the user chose it knowingly.

## Approaches

| Approach | Trade-off | Picked? |
|---|---|---|
| Two new actions (`request`, `confirm`) on the existing `employee-password-reset` function, link built by us via `generateLink`, sent by Resend | One public endpoint, role and status checks enforced, session never reaches the browser | Yes |
| Re-enable Supabase `resetPasswordForEmail` | Public endpoint, template is project wide, any role can trigger it | No |
| Separate new Edge Function | Duplicates CORS and client setup for no gain | No |

## Decided how

- `request`: always answers `{ok:true}`. Generates a recovery link only for an eligible active profile, at most one per 2 minutes and 5 per hour per account (counted from audit_logs), emails `${APP_URL}/auth/reset-password?token_hash=...`.
- `confirm` `{tokenHash, password}`: server runs `verifyOtp`, `updateUser`, then revokes all sessions of that user, logs an audit event and emails a "password changed" notice (my call).
- Page: `/auth/forgot-password` asks for the email and links to the code form; `/auth/reset-password` shows the new password form when `token_hash` is present (token removed from the address bar), else the existing code form. The token is only consumed on submit, so link scanners cannot burn it.
- Deploying the function is a separate step the user confirms.

## Left to the builder

Email wording and button styling.

## Sources

- `supabase/functions/employee-password-reset/index.ts` existing issue and redeem actions
- `supabase/functions/process-payslip-outbox/index.ts:206` Resend sender and env names
- `src/pages/ResetPasswordPage.tsx`, `src/App.tsx:136`

## Acceptance criteria (mirrored in task_spec.yaml)

- AC-1: When any active account requests a reset, then it receives a one time link; for unknown, inactive or resigned accounts nothing is sent and the response is identical.
- AC-2: When the link is opened and a new password is submitted, then the password changes, the link stops working and other sessions are revoked.
- AC-3: When the link is invalid or expired, or requests come faster than the limit, then no password changes and no extra email is sent.
- AC-4: The admin-issued code flow still works as before.
