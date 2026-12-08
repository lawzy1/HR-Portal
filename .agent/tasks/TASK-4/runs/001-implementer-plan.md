---
taskId: TASK-4
run: "001"
summary: >-
  Add a service role only SQL lookup of a user id by email, move the request work into the background after
  an immediate generic answer, check the rate limit before generating the link, return a specific error when
  the password is rejected after the link was used, and make the page derive the token from the address bar
  with a new link button.
filesToChange:
  - path: tl-concepts-hr-portal/supabase/migrations/20261208120000_auth_user_id_by_email.sql
    operation: CREATE
    reason: "AC-1: look up the account without minting a link"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/supabase/functions/employee-password-reset/index.ts
    operation: MODIFY
    reason: "AC-1, AC-2, AC-3: rate limit before generateLink, background work, specific rejection code"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/pages/ResetPasswordPage.tsx
    operation: MODIFY
    reason: "AC-3, AC-4: new link button, token kept in the address bar"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/lib/userFacingError.ts
    operation: MODIFY
    reason: "AC-3: message for a used link with a rejected password"
    symbolsRemoved: []
filesToRead:
  - tl-concepts-hr-portal/supabase/functions/employee-password-reset/index.ts
estimatedTestAdditions: 0
breakingChange: false
---

# Email reset fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use james-harness:executing-plans, after `james-time check-approved` passes.

**Goal:** Close the four weaknesses found in review.

- [ ] 1. Migration: `auth_user_id_by_email(text)` security definer, service_role only.
- [ ] 2. Function: `request` answers at once and runs `sendResetEmail` in `EdgeRuntime.waitUntil`; `confirm` returns the new code.
- [ ] 3. Page and messages.
- [ ] 4. `npm run lint`; deploy only after the user confirms (migration first).
