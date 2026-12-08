---
taskId: TASK-1
run: "001"
summary: >-
  Add an admin only RPC that moves one published payslip back to rejected with a reason and cancels its
  unsent email job, expose it through a React Query hook, and add a Revoke button with a reason dialog
  on published rows of the admin payroll table.
filesToChange:
  - path: tl-concepts-hr-portal/supabase/migrations/20261208090000_admin_revoke_payroll_record.sql
    operation: CREATE
    reason: "AC-1, AC-2: revoke_payroll_record RPC with admin, status and reason checks"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/lib/database.types.ts
    operation: MODIFY
    reason: "AC-1: type the new RPC for supabase.rpc"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/hooks/usePayroll.ts
    operation: MODIFY
    reason: "AC-1: useRevokePayrollRecord mutation"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/components/admin/AdminPayrollView.tsx
    operation: MODIFY
    reason: "AC-1: Revoke button and reason dialog for admins on published rows"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/components/admin/PayrollEntryModal.tsx
    operation: MODIFY
    reason: "AC-3: locked message points Admin to revoke before editing"
    symbolsRemoved: []
  - path: tl-concepts-hr-portal/src/i18n/messages/payroll.ts
    operation: MODIFY
    reason: "AC-1: vi/en labels for revoke"
    symbolsRemoved: []
filesToRead:
  - tl-concepts-hr-portal/supabase/migrations/20260908104732_admin_delete_any_payroll_record.sql
  - tl-concepts-hr-portal/supabase/migrations/20260825153557_phase10_business_alignment.sql
estimatedTestAdditions: 0
breakingChange: false
---

# Admin revoke published payslip Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use james-harness:executing-plans to implement this plan task-by-task, after `james-time check-approved` passes.

**Goal:** Admin can revoke one published payslip so HR/Accounting can fix and republish it.

**Architecture:** One SQL function reusing the existing `rejected` state; the existing submit, approve and outbox flow handles republishing (AC-3).

- [ ] 1. Migration `revoke_payroll_record(p_payroll_id uuid, p_reason text) returns uuid`, security invoker: require `is_admin()`, reason length >= 3, update the record where id matches, company matches and `publish_status = 'published'` to `rejected` with approval and publish fields nulled and `rejection_reason` set; raise if no row. Delete the `payslip_published` outbox job for that record when its status is not `sent`. Grant execute to authenticated only.
- [ ] 2. Apply the migration to Supabase; check AC-1 and AC-2 in a rolled back transaction.
- [ ] 3. Add the RPC to `database.types.ts` and `useRevokePayrollRecord` in `usePayroll.ts` (invalidate the same queries as delete).
- [ ] 4. AdminPayrollView: admin only Revoke button on published rows, dialog with required reason textarea, toast on result. Show `rejection_reason` where returned rows already display it, if they do.
- [ ] 5. PayrollEntryModal locked message mentions Admin revoke; i18n keys vi/en.
- [ ] 6. `npm run typecheck` and browser check of the dialog.
