# Fix email reset: link rotation, timing leak, retry UX (design)

Task: `TASK-4` · Status: approved · Approved by: user in chat, 2026-12-08 ("Sửa luôn")

## Intent

The email reset flow shipped in TASK-2 has four weaknesses found in review. The user asked to fix them.

## Goals, non-goals, anti-goals

- Goal: a throttled request never replaces a valid emailed link; response time does not reveal whether an account exists; a rejected new password gives accurate guidance; a refresh keeps the link working.
- Non-goal: changing eligibility rules or rate limit numbers.
- Anti-goal: a request that is throttled still rotating the token.

## Constraints

- Lookup by email must not mint a link. Supabase exposes no read by email through the admin API, so a service role only SQL function reads `auth.users`.
- Deploy order: migration first, then the function (the new function calls the lookup).

## Approaches

| Approach | Trade-off | Picked? |
|---|---|---|
| SQL function `auth_user_id_by_email`, rate limit before `generateLink`, work in `EdgeRuntime.waitUntil` | One small migration, fixes both root causes | Yes |
| Keep order and resend the new link when throttled | Defeats the email rate limit | No |
| Pre check by paging `listUsers` | Slow and unbounded | No |

## Decided how

- `request` validates the email, answers `{ok:true}` immediately and does the rest in the background (my call).
- Audit row is written before `generateLink` so two concurrent requests cannot both pass the limit (my call).
- `confirm` returns `RESET_LINK_USED_PASSWORD_REJECTED` when the password is rejected after the link was consumed; the page offers "Yêu cầu liên kết mới".
- The page keeps `token_hash` in the address bar so a refresh works; the token is one time and expires in an hour (my call, replaces the stripping).

## Left to the builder

Wording of the messages.

## Sources

- `.agent/tasks/TASK-4/evidence/trace.log`
- `supabase/functions/employee-password-reset/index.ts`

## Acceptance criteria (mirrored in task_spec.yaml)

- AC-1: When a second request comes inside the rate limit window, then the link in the first email still works and no new email is sent.
- AC-2: The response to a request is returned before any account lookup or email work.
- AC-3: When the new password is rejected after opening the link, then the message says the link was used and offers a new link.
- AC-4: When the reset page is refreshed with the link, then the new password form stays.
