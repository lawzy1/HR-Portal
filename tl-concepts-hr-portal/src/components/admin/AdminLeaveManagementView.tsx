import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Calendar,
  Plus,
  Save,
  Pencil,
} from 'lucide-react';
import { useHR } from '../../context/HRContext';
import { getUserFacingError } from '../../lib/userFacingError';
import { useAuth } from '../../context/AuthContext';
import { useEmployees } from '../../hooks/useEmployees';
import { useSignedImageUrl, AVATAR_TRANSFORM } from '../../hooks/useFileUpload';
import {
  useAllLeaveRequests,
  useUpdateLeaveStatus,
  useCompanyHolidays,
  useAddCompanyHoliday,
  useAllLeaveBalances,
  useAddLeaveAdjustment,
  useAllWorkEvents,
  useUpdateWorkEvent,
  useUpdateLeaveEntitlement,
  useUpdateLeaveExpiry,
  useCreateLeaveRequest,
  useCreateWorkEvent,
} from '../../hooks/useLeave';
import { formatDate } from '../../utils/formatters';
import { getLeaveDaysForRange } from '../../utils/workDays';
import { ResourceCalendar } from './ResourceCalendar';
import { SearchableSelect } from '../ui/SearchableSelect';
import { ModalPanel } from '../ui/ModalPanel';
import { LeaveCarryForwardDialog } from './LeaveCarryForwardDialog';

const RowAvatar: React.FC<{ path: string | null | undefined }> = ({ path }) => {
  const { data: url } = useSignedImageUrl(path, AVATAR_TRANSFORM);
  return url ? (
    <img src={url} alt="" className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0" loading="lazy" width={40} height={40} />
  ) : (
    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 shrink-0" />
  );
};

type EditTarget =
  | { kind: 'leave'; id: string; employeeId: string; name: string; leaveType: string; startDate: string; endDate: string; half: string; reason: string }
  | { kind: 'event'; id: string; name: string; eventType: string; date: string; minutes: number; reason: string };
const LEAVE_TYPES = ['Nghỉ phép năm', 'Nghỉ ốm / BHXH', 'Nghỉ không lương', 'Nghỉ thai sản', 'Nghỉ việc riêng (kết hôn, tang lễ)'];
type PendingAction = { requestId: string; employeeId: string; action: 'Đã duyệt' | 'Từ chối'; employeeName: string };
type AdjustmentTarget = { employeeId: string; companyId: string; employeeName: string; direction: 'add' | 'subtract' };

export const AdminLeaveManagementView: React.FC = () => {
  const { showToast } = useHR();
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(new Date()));
  const month = new Date().getMonth() + 1;
  const [balanceYear, setBalanceYear] = useState(year);
  const [showCarryForward, setShowCarryForward] = useState(false);

  const { data: allRequests } = useAllLeaveRequests();
  const { data: employees } = useEmployees();
  const { data: holidays } = useCompanyHolidays();
  const { data: allBalances } = useAllLeaveBalances(balanceYear);
  const { data: allWorkEvents } = useAllWorkEvents();
  const updateLeaveStatus = useUpdateLeaveStatus();
  const updateWorkEvent = useUpdateWorkEvent();
  const addLeaveAdjustment = useAddLeaveAdjustment();
  const updateLeaveEntitlement = useUpdateLeaveEntitlement();
  const updateLeaveExpiry = useUpdateLeaveExpiry();
  const createLeaveRequest = useCreateLeaveRequest();
  const createWorkEvent = useCreateWorkEvent();
  const addHoliday = useAddCompanyHoliday();

  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterDepartment, setFilterDepartment] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [approverComment, setApproverComment] = useState<string>('');
  const [newHolidayStartDate, setNewHolidayStartDate] = useState('');
  const [newHolidayEndDate, setNewHolidayEndDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [adjustmentTarget, setAdjustmentTarget] = useState<AdjustmentTarget | null>(null);
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [entitlementDrafts, setEntitlementDrafts] = useState<Record<string, string>>({});
  const [expiryDrafts, setExpiryDrafts] = useState<Record<string, string>>({});
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [quickEntry, setQuickEntry] = useState({ employeeId: '', kind: 'leave', date: '', endDate: '', reason: '', minutes: 15 });

  const requests = allRequests || [];
  const workEvents = allWorkEvents || [];
  const departments = Array.from(new Set((employees || []).map((e) => e.department).filter(Boolean)));

  const historyRows = [
    ...requests.map((req) => ({
      id: `leave-${req.id}`,
      employeeName: req.employees?.full_name,
      employeeCode: req.employees?.employee_code,
      department: req.employees?.department,
      typeLabel: req.leave_type,
      period: `${formatDate(req.start_date)} ~ ${formatDate(req.end_date)}`,
      amount: `${req.total_days} ngày (${req.half_day_option})`,
      reason: req.reason,
      status: req.status,
      sortDate: req.start_date,
      edit: { kind: 'leave', id: req.id, employeeId: req.employee_id, name: req.employees?.full_name || '', leaveType: req.leave_type, startDate: req.start_date, endDate: req.end_date, half: req.half_day_option || 'Cả ngày', reason: req.reason || '' } as EditTarget,
    })),
    ...workEvents.map((event) => ({
      id: `event-${event.id}`,
      employeeName: event.employees?.full_name,
      employeeCode: event.employees?.employee_code,
      department: event.employees?.department,
      typeLabel: event.event_type === 'extra_wfh' ? 'WFH thêm' : 'Đi trễ',
      period: formatDate(event.event_date),
      amount: event.minutes ? `${event.minutes} phút` : '—',
      reason: event.reason,
      status: event.status,
      sortDate: event.event_date,
      edit: { kind: 'event', id: event.id, name: event.employees?.full_name || '', eventType: event.event_type, date: event.event_date, minutes: event.minutes || 15, reason: event.reason || '' } as EditTarget,
    })),
  ].sort((a, b) => (a.sortDate < b.sortDate ? 1 : -1));

  const filteredRequests = historyRows.filter((row) => {
    const matchStatus = filterStatus === 'ALL' || row.status === filterStatus;
    const matchDept = filterDepartment === 'ALL' || row.department === filterDepartment;
    const term = searchTerm.toLowerCase();
    const matchSearch =
      (row.employeeName || '').toLowerCase().includes(term) ||
      (row.employeeCode || '').toLowerCase().includes(term) ||
      (row.reason || '').toLowerCase().includes(term);
    return matchStatus && matchDept && matchSearch;
  });

  const pendingRequests = requests.filter((r) => r.status === 'Chờ duyệt');
  const pendingWorkEvents = workEvents.filter((event) => event.status === 'Chờ duyệt');
  const pendingItems = [
    ...pendingRequests.map((req) => ({
      kind: 'leave' as const,
      id: req.id,
      employeeId: req.employee_id,
      employeeName: req.employees?.full_name || '',
      avatarPath: req.employees?.avatar_url,
      typeLabel: req.leave_type,
      period: `${formatDate(req.start_date)} đến ${formatDate(req.end_date)}`,
      amount: `${req.total_days} ngày - ${req.half_day_option}`,
      reason: req.reason,
      request: req,
    })),
    ...pendingWorkEvents.map((event) => ({
      kind: 'work_event' as const,
      id: event.id,
      employeeId: event.employee_id,
      employeeName: event.employees?.full_name || '',
      avatarPath: event.employees?.avatar_url,
      typeLabel: event.event_type === 'extra_wfh' ? 'WFH thêm' : 'Đi trễ',
      period: formatDate(event.event_date),
      amount: event.minutes ? `${event.minutes} phút` : '—',
      reason: event.reason,
      request: event,
    })),
  ];
  const approvedLateMinutes = workEvents
    .filter((event) =>
      event.status === 'Đã duyệt' &&
      event.event_type === 'late_arrival' &&
      Number(event.event_date.slice(0, 4)) === year &&
      Number(event.event_date.slice(5, 7)) === month
    )
    .reduce((sum, event) => sum + (event.minutes || 0), 0);

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    await updateLeaveStatus.mutateAsync({
      id: pendingAction.requestId,
      employeeId: pendingAction.employeeId,
      updates: {
        status: pendingAction.action,
        approver_comment: approverComment || null,
        approver_id: profile?.id,
      },
    });
    showToast(`Đã ${pendingAction.action.toLowerCase()} đơn nghỉ phép của ${pendingAction.employeeName}.`);
    setPendingAction(null);
    setApproverComment('');
  };

  const handleAddHoliday = async () => {
    if (!profile?.companyId) return;
    if (!newHolidayStartDate || !newHolidayEndDate) {
      showToast('Vui lòng chọn đủ ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (newHolidayEndDate < newHolidayStartDate) {
      showToast('Ngày kết thúc không được trước ngày bắt đầu.');
      return;
    }
    if (!newHolidayName.trim()) {
      showToast('Vui lòng nhập tên ngày nghỉ.');
      return;
    }

    try {
      const createdHolidays = await addHoliday.mutateAsync({
        companyId: profile.companyId,
        startDate: newHolidayStartDate,
        endDate: newHolidayEndDate,
        name: newHolidayName.trim(),
      });
      showToast(
        createdHolidays.length > 0
          ? `Đã thêm ${createdHolidays.length} ngày nghỉ lễ công ty.`
          : 'Các ngày trong khoảng này đã có trong lịch nghỉ lễ.',
      );
      setNewHolidayStartDate('');
      setNewHolidayEndDate('');
      setNewHolidayName('');
    } catch (error) {
      showToast(await getUserFacingError(error, 'Không thể thêm lịch nghỉ lễ. Vui lòng thử lại.'));
    }
  };

  const handleWorkEventStatus = async (id: string, status: 'Đã duyệt' | 'Từ chối') => {
    await updateWorkEvent.mutateAsync({ id, updates: { status, approver_id: profile?.id } });
    showToast(`Đã ${status.toLowerCase()} yêu cầu.`);
  };

  const handleAddAdjustment = async () => {
    const days = Number(adjustmentAmount);
    if (!adjustmentTarget || !profile?.id || days <= 0 || !Number.isInteger(days * 2) || !adjustmentReason.trim()) return;
    const amount = adjustmentTarget.direction === 'add' ? days : -days;
    await addLeaveAdjustment.mutateAsync({
      company_id: adjustmentTarget.companyId,
      employee_id: adjustmentTarget.employeeId,
      year: balanceYear,
      amount,
      reason: adjustmentReason.trim(),
      created_by: profile.id,
    });
    showToast(`Đã ${adjustmentTarget.direction === 'add' ? 'thêm' : 'trừ'} ${days} ngày phép cho ${adjustmentTarget.employeeName}.`);
    setAdjustmentTarget(null);
    setAdjustmentAmount('');
    setAdjustmentReason('');
  };

  const handleSaveEntitlement = async (employeeId: string, balanceId: string, currentEntitlement: number) => {
    const rawValue = entitlementDrafts[balanceId];
    if (rawValue === undefined) return;
    if (rawValue.trim() === '') {
      showToast('Hạn mức phép năm phải là một số không âm.');
      return;
    }
    const entitlement = Number(rawValue);
    if (!Number.isFinite(entitlement) || entitlement < 0) {
      showToast('Hạn mức phép năm phải là một số không âm.');
      return;
    }
    if (entitlement === currentEntitlement) {
      setEntitlementDrafts((drafts) => {
        const next = { ...drafts };
        delete next[balanceId];
        return next;
      });
      return;
    }

    try {
      await updateLeaveEntitlement.mutateAsync({ employeeId, year: balanceYear, entitlement });
      setEntitlementDrafts((drafts) => {
        const next = { ...drafts };
        delete next[balanceId];
        return next;
      });
      showToast('Đã lưu hạn mức phép năm.');
    } catch (error) {
      showToast(await getUserFacingError(error, 'Không thể lưu hạn mức phép năm. Vui lòng thử lại.'));
    }
  };

  const handleSaveEdit = async () => {
    if (!editTarget || !editTarget.reason.trim()) return;
    try {
      if (editTarget.kind === 'leave') {
        const { startDate, endDate, half } = editTarget;
        const totalDays = getLeaveDaysForRange({ start_date: startDate, end_date: endDate, half_day_option: half }, (holidays || []).map((h) => h.date));
        if (!startDate || endDate < startDate || totalDays <= 0) { showToast('Khoảng ngày nghỉ không hợp lệ hoặc không có ngày làm việc.'); return; }
        await updateLeaveStatus.mutateAsync({ id: editTarget.id, employeeId: editTarget.employeeId, updates: { leave_type: editTarget.leaveType, start_date: startDate, end_date: endDate, half_day_option: half, total_days: totalDays, reason: editTarget.reason.trim() } });
      } else {
        if (!editTarget.date || (editTarget.eventType === 'late_arrival' && editTarget.minutes <= 0)) return;
        await updateWorkEvent.mutateAsync({ id: editTarget.id, updates: { event_date: editTarget.date, minutes: editTarget.eventType === 'late_arrival' ? editTarget.minutes : null, reason: editTarget.reason.trim() } });
      }
      showToast(`Đã cập nhật yêu cầu của ${editTarget.name}.`);
      setEditTarget(null);
    } catch (error) { showToast(await getUserFacingError(error, 'Không thể cập nhật yêu cầu.')); }
  };

  const handleQuickEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile?.id || !quickEntry.employeeId || !quickEntry.date || !quickEntry.reason.trim()) return;
    const employee = (employees || []).find((item) => item.id === quickEntry.employeeId);
    if (!employee) return;
    try {
      if (quickEntry.kind === 'leave') {
        const endDate = quickEntry.endDate || quickEntry.date;
        const totalDays = getLeaveDaysForRange({ start_date: quickEntry.date, end_date: endDate, half_day_option: 'Cả ngày' }, (holidays || []).map((h) => h.date));
        if (endDate < quickEntry.date || totalDays <= 0) { showToast('Khoảng ngày nghỉ không hợp lệ hoặc không có ngày làm việc.'); return; }
        await createLeaveRequest.mutateAsync({ employeeId: employee.id, leaveType: 'Nghỉ phép năm', startDate: quickEntry.date, endDate, totalDays, halfDayOption: 'Cả ngày', reason: quickEntry.reason.trim(), status: 'Đã duyệt', approverId: profile.id });
      } else {
        await createWorkEvent.mutateAsync({ company_id: employee.company_id, employee_id: employee.id, event_type: quickEntry.kind === 'wfh' ? 'extra_wfh' : 'late_arrival', event_date: quickEntry.date, minutes: quickEntry.kind === 'late' ? quickEntry.minutes : null, reason: quickEntry.reason.trim(), status: 'Đã duyệt', approver_id: profile.id });
      }
      showToast('Đã ghi nhận hoạt động cho nhân viên.');
      setQuickEntry({ employeeId: '', kind: 'leave', date: '', endDate: '', reason: '', minutes: 15 });
    } catch (error) { showToast(await getUserFacingError(error, 'Không thể ghi nhận hoạt động.')); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Quản lý Ngày phép & Lịch Nghỉ toàn Công ty</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Duyệt yêu cầu xin nghỉ phép, quản lý lịch nghỉ lễ công ty và quỹ phép nhân sự.
          </p>
        </div>
      </div>

      <form onSubmit={handleQuickEntry} className="rounded-2xl border border-primary-100 bg-primary-50/45 p-5 shadow-sm">
        <div className="mb-4"><p className="text-xs font-bold uppercase tracking-wide text-primary-600">Ghi nhận trực tiếp</p><h2 className="mt-1 font-bold text-slate-900">Tạo nghỉ phép, WFH hoặc đi trễ cho nhân viên</h2></div>
        <div className="grid gap-3 md:grid-cols-5"><SearchableSelect value={quickEntry.employeeId} onChange={(value) => setQuickEntry({ ...quickEntry, employeeId: value })} placeholder="Chọn nhân viên" options={(employees || []).map((employee) => ({ value: employee.id, label: `${employee.full_name} · ${employee.employee_code}` }))} /><select value={quickEntry.kind} onChange={(e) => setQuickEntry({ ...quickEntry, kind: e.target.value, endDate: '' })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="leave">Nghỉ phép</option><option value="wfh">WFH</option><option value="late">Đi trễ</option></select><input required type="date" value={quickEntry.date} onChange={(e) => setQuickEntry({ ...quickEntry, date: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" />{quickEntry.kind === 'leave' ? <input type="date" value={quickEntry.endDate} min={quickEntry.date} onChange={(e) => setQuickEntry({ ...quickEntry, endDate: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /> : <input type="number" min="1" value={quickEntry.minutes} disabled={quickEntry.kind !== 'late'} onChange={(e) => setQuickEntry({ ...quickEntry, minutes: Number(e.target.value) })} placeholder="Phút đi trễ" className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm disabled:opacity-45" />}<input required value={quickEntry.reason} onChange={(e) => setQuickEntry({ ...quickEntry, reason: e.target.value })} placeholder="Lý do / ghi chú" className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></div>
        <button disabled={!isAdmin || createLeaveRequest.isPending || createWorkEvent.isPending} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50"><Plus className="h-4 w-4" /> Ghi nhận đã duyệt</button>
      </form>

      <ResourceCalendar employees={(employees || []).map((employee) => ({ id: employee.id, full_name: employee.full_name, employee_code: employee.employee_code }))} leaveRequests={requests} workEvents={workEvents} />

      {/* Pending requests (leave + WFH + late) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900 text-base">Yêu cầu cần Phê duyệt ({pendingItems.length})</h2>
            <p className="text-xs text-slate-500">Xem xét và phản hồi trực tiếp các đơn xin nghỉ phép, WFH thêm và đi trễ gửi từ nhân viên. Tổng đi trễ đã duyệt Tháng {month}/{year}: {approvedLateMinutes} phút.</p>
          </div>
        </div>

        {pendingItems.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <CheckCircle2 className="w-8 h-8 text-success-500 mx-auto mb-2" />
            <p className="font-medium text-slate-700 text-sm">Hiện tại không có yêu cầu nào đang chờ duyệt.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingItems.map((item) => (
              <div key={`${item.kind}-${item.id}`} className="relative pl-5 p-4 bg-white rounded-xl border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-amber-500" />
                <div className="flex items-start space-x-3">
                  <RowAvatar path={item.avatarPath} />
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-slate-900 text-sm">{item.employeeName}</span>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-primary-100 text-primary-800">{item.typeLabel}</span>
                    </div>
                    <p className="text-xs text-slate-700 mt-1">
                      {item.kind === 'leave' ? 'Thời gian' : 'Ngày'}: <b>{item.period}</b> ({item.amount})
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 italic">Lý do: "{item.reason}"</p>
                  </div>
                </div>

                {isAdmin ? <div className="flex items-center space-x-2 shrink-0">
                  <button
                    onClick={() => item.kind === 'leave'
                      ? setPendingAction({ requestId: item.id, employeeId: item.employeeId, action: 'Đã duyệt', employeeName: item.employeeName })
                      : handleWorkEventStatus(item.id, 'Đã duyệt')}
                    className="inline-flex h-9 w-28 items-center justify-center gap-1 bg-success-600 hover:bg-success-700 text-white rounded-xl text-xs font-bold shadow-md shadow-success-600/20 transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Duyệt</span>
                  </button>
                  <button
                    onClick={() => item.kind === 'leave'
                      ? setPendingAction({ requestId: item.id, employeeId: item.employeeId, action: 'Từ chối', employeeName: item.employeeName })
                      : handleWorkEventStatus(item.id, 'Từ chối')}
                    className="inline-flex h-9 w-28 items-center justify-center gap-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Từ chối</span>
                  </button>
                </div> : <span className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Chờ Admin xử lý</span>}
              </div>
            ))}
          </div>
        )}

        {/* Full log */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h3 className="font-bold text-slate-800 text-sm">Lịch sử Đơn nghỉ phép toàn công ty</h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input type="text" placeholder="Tìm theo tên, mã NV, lý do..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
              </div>
              <select value={filterDepartment} onChange={(e) => setFilterDepartment(e.target.value)} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700">
                <option value="ALL">Tất cả Phòng ban</option>
                {departments.map((d) => <option key={d} value={d!}>{d}</option>)}
              </select>
              <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700">
                <option value="ALL">Tất cả Trạng thái</option>
                <option value="Chờ duyệt">Chờ duyệt</option>
                <option value="Đã duyệt">Đã duyệt</option>
                <option value="Từ chối">Từ chối</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] tracking-wider border-y border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Nhân viên</th>
                  <th className="py-2.5 px-4">Loại nghỉ</th>
                  <th className="py-2.5 px-4">Thời gian</th>
                  <th className="py-2.5 px-4">Số ngày</th>
                  <th className="py-2.5 px-4">Lý do</th>
                  <th className="py-2.5 px-4">Trạng thái</th>
                  {isAdmin && <th className="py-2.5 px-4">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.length === 0 ? (
                  <tr><td colSpan={7} className="py-6 text-center text-slate-400">Không có đơn nghỉ phép nào phù hợp bộ lọc.</td></tr>
                ) : (
                  filteredRequests.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-900">{row.employeeName}</td>
                      <td className="py-3 px-4 font-medium text-primary-700">{row.typeLabel}</td>
                      <td className="py-3 px-4">{row.period}</td>
                      <td className="py-3 px-4 font-semibold">{row.amount}</td>
                      <td className="py-3 px-4 max-w-[200px] truncate">{row.reason}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                          row.status === 'Đã duyệt' ? 'bg-success-100 text-success-800' :
                          row.status === 'Từ chối' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {row.status}
                        </span>
                      </td>
                      {isAdmin && <td className="py-3 px-4"><button type="button" onClick={() => setEditTarget(row.edit)} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"><Pencil className="h-3 w-3" /> Sửa</button></td>}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Company holidays */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-lg bg-primary-100 text-primary-800 flex items-center justify-center font-bold">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900 text-base">Lịch nghỉ Lễ & Chế độ Công ty</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Từ ngày</label>
            <input type="date" value={newHolidayStartDate} onChange={(e) => setNewHolidayStartDate(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Đến ngày</label>
            <input type="date" min={newHolidayStartDate || undefined} value={newHolidayEndDate} onChange={(e) => setNewHolidayEndDate(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs" />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Tên ngày nghỉ</label>
            <input type="text" value={newHolidayName} onChange={(e) => setNewHolidayName(e.target.value)} placeholder="VD: Tết Dương Lịch" className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs" />
          </div>
          <button onClick={handleAddHoliday} disabled={addHoliday.isPending} className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{addHoliday.isPending ? 'Đang thêm...' : 'Thêm'}</span>
          </button>
          <p className="basis-full text-[10px] text-slate-500">Nếu chỉ nghỉ một ngày, chọn cùng một ngày ở cả hai ô.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] tracking-wider border-y border-slate-200">
              <tr>
                <th className="py-3 px-4">Ngày</th>
                <th className="py-3 px-4">Tên Lễ / Sự kiện</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!holidays || holidays.length === 0 ? (
                <tr><td colSpan={2} className="py-6 text-center text-slate-400">Chưa có ngày nghỉ lễ nào — thêm ở form phía trên.</td></tr>
              ) : (
                holidays.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">{formatDate(h.date)}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{h.name}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Company-wide leave balance table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h2 className="font-bold text-slate-900 text-base">Bảng Quỹ phép Nhân sự toàn Công ty ({(allBalances || []).length} nhân viên)</h2>
          <div className="flex items-center gap-2">
            <select aria-label="Năm quỹ phép" value={balanceYear}
              onChange={(event) => setBalanceYear(Number(event.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs">
              {[year - 1, year, year + 1].map((option) => <option key={option} value={option}>Năm {option}</option>)}
            </select>
            {balanceYear <= year && (
              <button type="button" onClick={() => setShowCarryForward(true)}
                className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-bold text-white">
                Chuyển phép sang năm sau
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] tracking-wider border-y border-slate-200">
              <tr>
                <th className="py-3 px-4">Mã & Nhân viên</th>
                <th className="py-3 px-4">Phòng ban</th>
                <th className="py-3 px-4">Hạn mức năm</th>
                <th className="py-3 px-4">Hạn dùng quỹ phép</th>
                <th className="py-3 px-4">Tổng quỹ</th>
                <th className="py-3 px-4">Đã sử dụng</th>
                <th className="py-3 px-4">Đang chờ duyệt</th>
                <th className="py-3 px-4">Khả dụng còn lại</th>
                <th className="py-3 px-4">Điều chỉnh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(allBalances || []).map((bal) => (
                <tr key={bal.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900 flex items-center space-x-2.5">
                    <RowAvatar path={bal.employees?.avatar_url} />
                    <div>
                      <span>{bal.employees?.full_name}</span>
                      <span className="block text-[10px] text-slate-400 font-mono">{bal.employees?.employee_code}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">{bal.employees?.department}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={entitlementDrafts[bal.id] ?? String(bal.annual_entitlement)}
                        onChange={(e) => setEntitlementDrafts((drafts) => ({ ...drafts, [bal.id]: e.target.value }))}
                        className="w-20 p-1.5 bg-white border border-slate-300 rounded-lg font-bold"
                        aria-label={`Hạn mức phép năm của ${bal.employees?.full_name || 'nhân viên'}`}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEntitlement(bal.employee_id, bal.id, bal.annual_entitlement)}
                        disabled={
                          updateLeaveEntitlement.isPending ||
                          entitlementDrafts[bal.id] === undefined ||
                          entitlementDrafts[bal.id].trim() === '' ||
                          Number(entitlementDrafts[bal.id]) === bal.annual_entitlement
                        }
                        className="inline-flex items-center gap-1 px-2 py-1.5 bg-primary-600 text-white rounded-lg text-[11px] font-bold hover:bg-primary-700 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> Lưu
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <input type="date" value={expiryDrafts[bal.id] ?? bal.expiry_date ?? ''} onChange={(e) => setExpiryDrafts((drafts) => ({ ...drafts, [bal.id]: e.target.value }))} className="rounded-lg border border-slate-300 bg-white p-1.5 text-xs" />
                      <button type="button" onClick={() => void updateLeaveExpiry.mutateAsync({ balanceId: bal.id, expiryDate: expiryDrafts[bal.id] ?? bal.expiry_date ?? '' }).then(() => { setExpiryDrafts((drafts) => { const next = { ...drafts }; delete next[bal.id]; return next; }); showToast('Đã cập nhật hạn dùng quỹ phép.'); }).catch(async (error) => showToast(await getUserFacingError(error, 'Không thể cập nhật hạn dùng.')))} disabled={!expiryDrafts[bal.id] || updateLeaveExpiry.isPending} className="rounded-lg bg-primary-600 px-2 py-1.5 text-[11px] font-bold text-white disabled:bg-slate-100 disabled:text-slate-400"><Save className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-semibold">
                    {bal.total_accumulated} ngày
                    {(bal.carry_forward_days > 0 || bal.carry_forward_expires_on) && (
                      <span className="block text-[11px] font-medium text-slate-500">
                        Phép chuyển: {bal.carry_forward_days} ngày
                        {bal.carry_forward_expires_on && ` · Hạn ${formatDate(bal.carry_forward_expires_on)}`}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-success-600 font-bold">{bal.used_days} ngày</td>
                  <td className="py-3 px-4 text-amber-600 font-bold">{bal.pending_days} ngày</td>
                  <td className="py-3 px-4 font-extrabold text-primary-700 text-sm">{bal.remaining_days} ngày</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustmentAmount('');
                          setAdjustmentReason('');
                          setAdjustmentTarget({
                            employeeId: bal.employee_id,
                            companyId: bal.company_id,
                            employeeName: bal.employees?.full_name || '',
                            direction: 'add',
                          });
                        }}
                        className="px-2.5 py-1 bg-success-50 text-success-700 rounded-lg font-bold hover:bg-success-100 cursor-pointer"
                      >
                        + ngày
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustmentAmount('');
                          setAdjustmentReason('');
                          setAdjustmentTarget({
                            employeeId: bal.employee_id,
                            companyId: bal.company_id,
                            employeeName: bal.employees?.full_name || '',
                            direction: 'subtract',
                          });
                        }}
                        className="px-2.5 py-1 bg-rose-50 text-rose-700 rounded-lg font-bold hover:bg-rose-100 cursor-pointer"
                      >
                        − ngày
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Approval comment modal */}
      {pendingAction && (
        <ModalPanel size="md">
            <h3 className="text-lg font-bold text-slate-900">Xác nhận {pendingAction.action} đơn nghỉ của {pendingAction.employeeName}</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú / Nhận xét của Admin (Không bắt buộc):</label>
              <textarea rows={3} value={approverComment} onChange={(e) => setApproverComment(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-primary-500" />
            </div>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button onClick={() => setPendingAction(null)} className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer">Hủy bỏ</button>
              <button
                onClick={handleConfirmAction}
                disabled={updateLeaveStatus.isPending}
                className={`px-4 py-2 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 ${pendingAction.action === 'Đã duyệt' ? 'bg-success-600 hover:bg-success-700' : 'bg-rose-600 hover:bg-rose-700'}`}
              >
                Xác nhận {pendingAction.action}
              </button>
            </div>
        </ModalPanel>
      )}

      {showCarryForward && (
        <LeaveCarryForwardDialog sourceYear={balanceYear} currentYear={year}
          onClose={() => setShowCarryForward(false)}
          onComplete={(count) => {
            setShowCarryForward(false);
            if (count > 0) setBalanceYear(balanceYear + 1);
            showToast(count > 0 ? `Đã chuyển phép cho ${count} nhân viên.` : 'Các khoản phép này đã được chuyển.');
          }}
        />
      )}
      {adjustmentTarget && (
        <ModalPanel size="lg">
            <h3 className="text-lg font-bold text-slate-900">
              {adjustmentTarget.direction === 'add' ? 'Thêm ngày phép' : 'Trừ ngày phép'}: {adjustmentTarget.employeeName}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số ngày cần {adjustmentTarget.direction === 'add' ? 'thêm' : 'trừ'}</label>
              <div className="relative">
                <span className={`absolute left-3 top-1/2 -translate-y-1/2 text-base font-black ${adjustmentTarget.direction === 'add' ? 'text-success-700' : 'text-rose-700'}`}>
                  {adjustmentTarget.direction === 'add' ? '+' : '−'}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.5"
                  step="0.5"
                  value={adjustmentAmount}
                  onKeyDown={(event) => ['-', '+', 'e', 'E'].includes(event.key) && event.preventDefault()}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (!next.startsWith('-') && !next.startsWith('+')) setAdjustmentAmount(next);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-8 pr-3 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lý do bắt buộc</label>
              <textarea rows={3} value={adjustmentReason} onChange={(e) => setAdjustmentReason(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs" />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setAdjustmentTarget(null)} className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-semibold cursor-pointer">Hủy</button>
              <button onClick={handleAddAdjustment} disabled={addLeaveAdjustment.isPending || Number(adjustmentAmount) <= 0 || !Number.isInteger(Number(adjustmentAmount) * 2) || !adjustmentReason.trim()} className="px-4 py-2 bg-primary-600 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer">
                {adjustmentTarget.direction === 'add' ? 'Lưu thêm ngày' : 'Lưu trừ ngày'}
              </button>
            </div>
        </ModalPanel>
      )}
      {editTarget && (
        <ModalPanel size="xl">
          <h3 className="text-xl font-bold text-slate-900">Điều chỉnh yêu cầu: {editTarget.name}</h3>
          {(() => {
            const input = 'w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm';
            const set = (patch: Partial<EditTarget>) => setEditTarget({ ...editTarget, ...patch } as EditTarget);
            return editTarget.kind === 'leave' ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <select value={editTarget.leaveType} onChange={(e) => set({ leaveType: e.target.value })} className={`${input} md:col-span-2`}>{LEAVE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                <input type="date" value={editTarget.startDate} onChange={(e) => set({ startDate: e.target.value })} className={input} />
                <input type="date" value={editTarget.endDate} min={editTarget.startDate} onChange={(e) => set({ endDate: e.target.value })} className={input} />
                <select value={editTarget.half} onChange={(e) => set({ half: e.target.value })} className={`${input} md:col-span-2`}>{['Cả ngày', 'Buổi sáng', 'Buổi chiều'].map((o) => <option key={o}>{o}</option>)}</select>
                <p className="md:col-span-2 text-xs text-slate-600">Số ngày trừ phép sau khi sửa: <b>{getLeaveDaysForRange({ start_date: editTarget.startDate, end_date: editTarget.endDate, half_day_option: editTarget.half }, (holidays || []).map((h) => h.date))} ngày</b> (không tính T7, CN, ngày lễ)</p>
                <textarea rows={16} value={editTarget.reason} onChange={(e) => set({ reason: e.target.value })} className={`${input} md:col-span-2 min-h-[45vh]`} />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <input type="date" value={editTarget.date} onChange={(e) => set({ date: e.target.value })} className={input} />
                {editTarget.eventType === 'late_arrival' && <input type="number" min="1" value={editTarget.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} className={input} />}
                <textarea rows={16} value={editTarget.reason} onChange={(e) => set({ reason: e.target.value })} className={`${input} md:col-span-2`} />
              </div>
            );
          })()}
          <div className="flex justify-end gap-2">
            <button onClick={() => setEditTarget(null)} className="px-5 py-2.5 bg-slate-100 rounded-xl text-sm font-semibold cursor-pointer">Hủy</button>
            <button onClick={handleSaveEdit} disabled={updateLeaveStatus.isPending || updateWorkEvent.isPending || !editTarget.reason.trim()} className="px-5 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-bold disabled:opacity-50 cursor-pointer">Lưu thay đổi</button>
          </div>
        </ModalPanel>
      )}
    </div>
  );
};
