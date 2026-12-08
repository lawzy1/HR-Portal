---
taskId: TASK-2
run: "001"
summary: >-
  Add request and confirm actions to the employee-password-reset Edge Function (eligibility check, rate
  limit, recovery link sent through Resend, server side verifyOtp and password update with session
  revocation), and let ResetPasswordPage show an email request form or a new password form from the link.
filesToChange:
  - path: tl-concepts-hr-portal/supabase/functions/employee-password-reset/index.ts
    operation: MODIFY
    reason: "AC-1, AC-2, AC-3: request and confirm actions; AC-4: issue and redeem untouched"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/pages/ResetPasswordPage.tsx
    operation: MODIFY
    reason: "AC-1, AC-2: email request mode and token mode; AC-4: code mode kept"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/lib/userFacingError.ts
    operation: MODIFY
    reason: "AC-3: message for an invalid or expired link"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/codebase.md
    operation: MODIFY
    reason: "Replace the stale note about the old email reset flow"
    symbolsRemoved: []
filesToRead:
  - tl-concepts-hr-portal/supabase/functions/process-payslip-outbox/index.ts
  - tl-concepts-hr-portal/src/App.tsx
estimatedTestAdditions: 0
breakingChange: false
---

# Email password reset Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use james-harness:executing-plans, after `james-time check-approved` passes.

**Goal:** Email reset for every active role, running next to the admin issued code flow.

- [ ] 1. Function: `request` (always `{ok:true}`; eligible profile via generateLink; rate limit from audit_logs; Resend email) and `confirm` (verifyOtp, updateUser, global signOut, audit, notice email).
- [ ] 2. Page: three modes (request, code, token), token stripped from the URL, submit calls `confirm`.
- [ ] 3. Error message for `RESET_LINK_INVALID`; update codebase.md.
- [ ] 4. `npm run lint`; do not deploy until the user confirms.
