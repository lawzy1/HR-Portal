create table public.leave_carry_forwards (
  employee_id uuid not null references public.employees(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  source_year integer not null check (source_year between 1900 and 9998),
  amount numeric not null check (amount > 0),
  expires_on date,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (employee_id, source_year),
  check (expires_on between make_date(source_year + 1, 1, 1) and make_date(source_year + 1, 12, 31))
);

alter table public.leave_carry_forwards enable row level security;
revoke all on public.leave_carry_forwards from public, anon, authenticated;
grant select on public.leave_carry_forwards to authenticated;
create policy "Read company leave transfers"
  on public.leave_carry_forwards for select to authenticated
  using (company_id = public.current_company_id() and public.is_backoffice());

alter table public.leave_balances
  add column carry_forward_days numeric not null default 0,
  add column carry_forward_expires_on date;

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
  v_carried_days numeric;
  v_carry_expiry date;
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

  select cf.amount, cf.expires_on
  into v_carried_days, v_carry_expiry
  from public.leave_carry_forwards cf
  where cf.employee_id = p_employee_id and cf.source_year = p_year - 1;

  -- Once the credit expires, retain only the part already used. Usage follows
  -- the existing balance rule that attributes a request to its start date.
  if v_carry_expiry < (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    select least(v_carried_days, coalesce(sum(lr.total_days), 0)) into v_carried_days
    from public.leave_requests lr
    where lr.employee_id = p_employee_id
      and lr.status = 'Đã duyệt'
      and lr.start_date between make_date(p_year, 1, 1) and v_carry_expiry;
  end if;

  update public.leave_balances
  set manual_adjustment = v_adjustment,
      carry_forward_days = coalesce(v_carried_days, 0),
      carry_forward_expires_on = v_carry_expiry,
      total_accumulated = greatest(
        0,
        coalesce(v_carried_days, 0) + case
          when v_accrual_mode = 'contract_monthly' then v_accrued_months + v_adjustment
          else v_adjustment
        end
      )
  where employee_id = p_employee_id and year = p_year;
end;
$$;

create function public.confirm_leave_carry_forward(
  p_source_year integer, p_entries jsonb, p_expires_on date default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid := public.current_company_id();
  v_current_year integer := extract(year from now() at time zone 'Asia/Ho_Chi_Minh');
  v_entry record;
  v_remaining numeric;
  v_pending numeric;
  v_count integer := 0;
begin
  if auth.uid() is null or v_company_id is null or public.is_backoffice() is not true then
    raise exception 'Bạn không có quyền chuyển phép.';
  end if;
  if p_source_year is null or p_source_year < 1900 or p_source_year >= v_current_year then
    raise exception 'Chỉ có thể xác nhận chuyển phép sau khi năm nguồn kết thúc.';
  end if;
  if p_expires_on is not null and extract(year from p_expires_on) <> p_source_year + 1 then
    raise exception 'Hạn dùng phép chuyển phải nằm trong năm nhận phép.';
  end if;
  if jsonb_typeof(p_entries) is distinct from 'array' then
    raise exception 'Danh sách chuyển phép không hợp lệ.';
  end if;

  for v_entry in
    select entry.employee_id, entry.amount
    from jsonb_to_recordset(p_entries) as entry(employee_id uuid, amount numeric)
    order by entry.employee_id
  loop
    if v_entry.amount is null or v_entry.amount <= 0 or v_entry.amount in ('NaN', 'Infinity') then
      raise exception 'Số ngày chuyển phải lớn hơn 0.';
    end if;
    perform 1 from public.employees e
    where e.id = v_entry.employee_id
      and e.company_id = v_company_id and e.status <> 'Đã nghỉ việc'
    for update;
    if not found then
      raise exception 'Danh sách có nhân viên không còn đủ điều kiện chuyển phép.';
    end if;

    if exists (
      select 1 from public.leave_carry_forwards cf
      where cf.employee_id = v_entry.employee_id and cf.source_year = p_source_year
    ) then
      continue;
    end if;

    perform public.refresh_leave_accrual(v_entry.employee_id, p_source_year);
    select lb.remaining_days, lb.pending_days into strict v_remaining, v_pending
    from public.leave_balances lb
    where lb.employee_id = v_entry.employee_id and lb.year = p_source_year;
    if v_pending > 0 or v_entry.amount > v_remaining then
      raise exception 'Số dư đã thay đổi hoặc có đơn chờ duyệt. Vui lòng tải lại và kiểm tra trước khi chuyển.';
    end if;

    insert into public.leave_carry_forwards (employee_id, company_id, source_year, amount, expires_on)
    values (v_entry.employee_id, v_company_id, p_source_year, v_entry.amount, p_expires_on);
    perform public.refresh_leave_accrual(v_entry.employee_id, p_source_year + 1);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.confirm_leave_carry_forward(integer, jsonb, date) from public, anon;
grant execute on function public.confirm_leave_carry_forward(integer, jsonb, date) to authenticated;
