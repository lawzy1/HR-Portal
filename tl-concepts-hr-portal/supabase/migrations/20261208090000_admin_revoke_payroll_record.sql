-- Admin can revoke a single published payslip. It returns to 'rejected' so
-- HR/Accounting can fix it and resubmit through the normal approval flow;
-- approve_payroll_month queues the email again on republish. The employee
-- stops seeing it immediately (RLS only exposes 'published'). An email that
-- was already sent cannot be recalled, but an unsent job is cancelled.

create or replace function public.revoke_payroll_record(p_payroll_id uuid, p_reason text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Chỉ Admin được thu hồi phiếu lương.';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Vui lòng nhập lý do thu hồi.';
  end if;

  update public.payroll_records
  set publish_status = 'rejected',
      approved_at = null,
      approved_by = null,
      published_at = null,
      published_by = null,
      rejection_reason = trim(p_reason)
  where id = p_payroll_id
    and company_id = public.current_company_id()
    and publish_status = 'published'
  returning id into v_id;

  if v_id is null then
    raise exception 'Không tìm thấy phiếu lương đã phát hành để thu hồi.';
  end if;

  delete from public.notification_outbox
  where company_id = public.current_company_id()
    and event_type = 'payslip_published'
    and entity_id = p_payroll_id
    and status <> 'sent';

  return v_id;
end;
$$;

revoke all on function public.revoke_payroll_record(uuid, text) from public, anon;
grant execute on function public.revoke_payroll_record(uuid, text) to authenticated;
