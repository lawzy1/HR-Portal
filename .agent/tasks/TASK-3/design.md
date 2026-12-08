# Reset password page UI: prominent admin code button (design)

Task: `TASK-3` · Status: approved · Approved by: user in chat, 2026-12-08 (request to make the admin code button clearer)

## Intent

On the forgot password page the "Tôi có mã tạm do Admin cấp" option is a plain text link and is easy to miss. The user wants it to read as a real button.

## Goals, non-goals, anti-goals

- Goal: the code option is a full width outlined button under the main button, separated by an "hoặc" divider; the code page gets the same kind of button back to the email form.
- Non-goal: changing the reset logic.
- Anti-goal: making the secondary button look more important than "Gửi liên kết đặt lại".

## Constraints

Tailwind classes only, same green palette as the page.

## Approaches

| Approach | Trade-off | Picked? |
|---|---|---|
| Outlined secondary button with divider | Clear but secondary | Yes |
| Equal weight tabs | Heavier change for the same clarity | No |

## Decided how

Edit `ResetPasswordPage.tsx` only (my call).

## Left to the builder

Exact spacing.

## Sources

- `src/pages/ResetPasswordPage.tsx`

## Acceptance criteria (mirrored in task_spec.yaml)

- AC-1: On the forgot password page the admin code option is a visible bordered button below an "hoặc" divider.
- AC-2: On the code page a visible button leads back to the email form.
