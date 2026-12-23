import { useState } from 'react';
import { useAllLeaveBalances, useConfirmLeaveCarryForward, useLeaveCarryForwards } from '../../hooks/useLeave';
import { getUserFacingError } from '../../lib/userFacingError';
import { formatDate } from '../../utils/formatters';
import { ModalPanel } from '../ui/ModalPanel';

export function LeaveCarryForwardDialog({ sourceYear, currentYear, onClose, onComplete }: {
  sourceYear: number;
  currentYear: number;
  onClose: () => void;
  onComplete: (count: number) => void;
}) {
  const targetYear = sourceYear + 1;
  const balances = useAllLeaveBalances(sourceYear);
  const transfers = useLeaveCarryForwards(sourceYear);
  const confirmation = useConfirmLeaveCarryForward(sourceYear);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState('');

  const priorTransfers = new Map(transfers.data?.map((transfer) => [transfer.employee_id, transfer]));
  const rows = (balances.data ?? []).flatMap((balance) => {
    const remaining = balance.remaining_days ?? 0;
    const transfer = priorTransfers.get(balance.employee_id);
    if (!transfer && remaining <= 0 && balance.pending_days <= 0) return [];
    const eligible = !transfer && balance.pending_days <= 0;
    const amount = amounts[balance.employee_id] ?? String(eligible ? remaining : 0);
    return [{ balance, remaining, transfer, eligible, amount }];
  });
  const entries = rows.filter(({ eligible, amount }) => eligible && Number(amount) > 0)
    .map(({ balance, amount }) => ({ employee_id: balance.employee_id, amount: Number(amount) }));
  const invalidAmount = rows.some(({ eligible, amount, remaining }) =>
    eligible && (!Number.isFinite(Number(amount)) || Number(amount) < 0 || Number(amount) > remaining)
  );
  const loading = balances.isFetching || transfers.isFetching;
  const loadError = balances.isError || transfers.isError;
  const canSubmit = sourceYear < currentYear && !loading && !loadError &&
    !invalidAmount && entries.length > 0 && !confirmation.isPending;

  return (
    <ModalPanel size="lg">
      <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        if (!canSubmit) return;
        setError('');
        try {
          onComplete(await confirmation.mutateAsync({ entries, expiry }));
        } catch (cause) {
          setError(await getUserFacingError(cause, 'Chưa thể chuyển phép. Kiểm tra số dư và đơn chờ duyệt rồi thử lại.'));
        }
      }}>
        <h3 className="text-lg font-bold text-slate-900">Chuyển phép từ {sourceYear} sang {targetYear}</h3>
        <p className="text-sm text-slate-600">Nhập số ngày chuyển cho từng nhân viên. Nhập 0 để bỏ qua.</p>
        {sourceYear >= currentYear && (
          <p className="text-sm text-amber-700">Có thể xem trước. Xác nhận chuyển phép từ 01/01/{targetYear}.</p>
        )}
        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          Hạn dùng phép chuyển (tùy chọn)
          <input type="date" min={`${targetYear}-01-01`} max={`${targetYear}-12-31`}
            value={expiry} onChange={(event) => setExpiry(event.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-1" />
        </label>
        {loadError ? (
          <p role="alert" className="text-sm text-rose-700">Không tải được danh sách phép tồn.</p>
        ) : rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="border-b border-slate-200">
                <tr>
                  <th className="p-2">Nhân viên</th>
                  <th className="p-2">Còn lại</th>
                  <th className="p-2">Số ngày chuyển</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ balance, remaining, transfer, eligible, amount }) => {
                  const name = balance.employees?.full_name ?? '';
                  return (
                    <tr key={balance.employee_id}>
                      <td className="p-2">{name}</td>
                      <td className="p-2">{remaining}</td>
                      <td className="p-2">
                        {transfer ? (
                          <span>Đã chuyển {transfer.amount} ngày{transfer.expires_on && ` · Hạn ${formatDate(transfer.expires_on)}`}</span>
                        ) : eligible ? (
                          <input type="number" min={0} max={remaining} step="any" inputMode="decimal"
                            aria-label={`Số ngày chuyển của ${name}`} value={amount}
                            onChange={(event) => setAmounts({ ...amounts, [balance.employee_id]: event.target.value })}
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1" />
                        ) : (
                          <span className="text-amber-700">Còn {balance.pending_days} ngày chờ duyệt</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-600">{loading ? 'Đang tải số dư…' : 'Không có phép tồn để chuyển.'}</p>
        )}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={confirmation.isPending}
            className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold">Đóng</button>
          <button type="submit" disabled={!canSubmit}
            className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {confirmation.isPending ? 'Đang chuyển…' : `Xác nhận chuyển (${entries.length} nhân viên)`}
          </button>
        </div>
      </form>
    </ModalPanel>
  );
}
