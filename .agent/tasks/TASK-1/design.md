# Admin revoke published payslip (design)

Task: `TASK-1` · Status: approved · Approved by: user in chat, 2026-12-08 ("Duyệt, làm luôn")

## Intent

Admin published a payslip that was wrong for one employee and needs to pull it back so Accounting can fix and republish it. Today the only option is deleting the record, which loses the data and the approval trail.

## Goals, non-goals, anti-goals

- Goal: Admin revokes one published payslip with a required reason; it goes back to `rejected` so HR/Accounting can edit and resubmit.
- Non-goal: revoking a whole month at once; emailing the employee about the revocation.
- Anti-goal: the employee still sees the revoked payslip, or a queued email still goes out after revoke.

## Constraints

- An email already sent cannot be recalled; revoke only hides the payslip in the portal.
- Existing guard `guard_payroll_workflow` already allows Admin to move `published` to `rejected`.

## Approaches

| Approach | Trade-off | Picked? |
|---|---|---|
| RPC `revoke_payroll_record` moving the record to `rejected` | Reuses existing edit, resubmit, approve and email flow | Yes |
| New `revoked` status | More constraint, label and filter changes for the same outcome | No |
| Keep delete and recreate | Loses data and audit trail | No |

## Decided how

- New migration with `revoke_payroll_record(p_payroll_id uuid, p_reason text)`, admin only, reason at least 3 characters, clears approval/publish fields, sets `rejection_reason`, deletes any not yet sent `payslip_published` outbox job for that record (my call).
- Hook `useRevokePayrollRecord` in `usePayroll.ts`.
- Admin payroll table: "Thu hồi" button on published rows, confirm dialog with reason input.
- Update the locked message in `PayrollEntryModal.tsx` to mention revoke (my call).

## Left to the builder

Icon choice and i18n keys.

## Sources

- `supabase/migrations/20260825153557_phase10_business_alignment.sql:266` guard_payroll_workflow
- `supabase/migrations/20260825133919_phase9_contract_kpi_notifications.sql:489` approve_payroll_month and outbox insert
- `supabase/migrations/20260908104732_admin_delete_any_payroll_record.sql` delete RPC and outbox cleanup
- `supabase/functions/process-payslip-outbox/index.ts:284` worker only sends for published records

## Acceptance criteria (mirrored in task_spec.yaml)

- AC-1: When Admin revokes a published payslip with a reason, then it becomes `rejected` with that reason and the employee no longer sees it.
- AC-2: When a non-admin calls revoke, or the payslip is not published, or the reason is empty, then the call fails and nothing changes.
- AC-3: When a revoked payslip is fixed, resubmitted and approved, then it is published again and the email is queued again.
