---
taskId: TASK-3
run: "001"
summary: >-
  Replace the plain text link to the admin code form with an outlined button under an hoặc divider, and add
  a matching button on the code form that leads back to the email form.
filesToChange:
  - path: tl-concepts-hr-portal/src/pages/ResetPasswordPage.tsx
    operation: MODIFY
    reason: "AC-1, AC-2: secondary buttons between the two reset flows"
    symbolsRemoved: []
filesToRead:
  - tl-concepts-hr-portal/src/pages/ResetPasswordPage.tsx
estimatedTestAdditions: 0
breakingChange: false
---

# Reset page buttons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use james-harness:executing-plans, after `james-time check-approved` passes.

**Goal:** Both reset flows are easy to find from each other.

- [ ] 1. Add a shared outlined button style and the divider on the request page.
- [ ] 2. Add the button back to the email form on the code page.
- [ ] 3. `npm run lint`, look at both pages in the browser.
