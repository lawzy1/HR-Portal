-- Calculate accrued days independently of annual entitlement.
create or replace function public.refresh_leave_accrual(p_employee_id uuid, p_year integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid;
  v_accrual_mode text;
  v_contract_start date;
  v_default_entitlement numeric;
  v_accrued_months numeric := 0;
  v_adjustment numeric;
begin
  select e.company_id, e.leave_accrual_mode
  into v_company_id, v_accrual_mode
  from public.employees e
  where e.id = p_employee_id;

  if v_company_id is null
     or v_company_id <> public.current_company_id()
     or (not public.is_backoffice() and p_employee_id <> public.current_employee_id())
  then
    raise exception 'Không có quyền cập nhật quỹ phép này.';
  end if;

  select coalesce(cs.annual_leave_entitlement, 12)
  into v_default_entitlement
  from public.company_settings cs
  where cs.company_id = v_company_id;
  v_default_entitlement := coalesce(v_default_entitlement, 12);

  insert into public.leave_balances (
    company_id, employee_id, year, annual_entitlement, total_accumulated, expiry_date
  ) values (
    v_company_id, p_employee_id, p_year, v_default_entitlement, 0, make_date(p_year, 12, 31)
  ) on conflict (employee_id, year) do nothing;

  select coalesce(sum(a.amount), 0) into v_adjustment
  from public.leave_balance_adjustments a
  where a.employee_id = p_employee_id and a.year = p_year;

  if v_accrual_mode = 'contract_monthly' then
    select min(c.start_date) into v_contract_start
    from public.contracts c
    where c.employee_id = p_employee_id
      and c.company_id = v_company_id
      and c.publish_status = 'published'
      and c.type <> 'Thử việc'
      and c.type <> 'Phụ lục hợp đồng';

    if v_contract_start is not null then
      select count(*)::numeric into v_accrued_months
      from generate_series(
        v_contract_start::timestamp,
        least(current_date, make_date(p_year, 12, 31))::timestamp,
        interval '1 month'
      ) as accrued_on
      where accrued_on::date >= make_date(p_year, 1, 1);
    end if;
  end if;

  update public.leave_balances
  set manual_adjustment = v_adjustment,
      total_accumulated = greatest(
        0,
        case
          when v_accrual_mode = 'contract_monthly' then v_accrued_months + v_adjustment
          else v_adjustment
        end
      )
  where employee_id = p_employee_id and year = p_year;
end;
$$;
