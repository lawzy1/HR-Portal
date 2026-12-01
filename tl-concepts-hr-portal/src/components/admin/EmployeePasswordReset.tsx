import React, { useState } from 'react';
import { ConfirmationDialog } from '../ConfirmationDialog';
import { supabase } from '../../lib/supabaseClient';
import { getUserFacingError } from '../../lib/userFacingError';

export function EmployeePasswordReset({ profileId, name }: { profileId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [issued, setIssued] = useState<{ code: string; email: string } | null>(null);
  const [error, setError] = useState('');
  const close = () => { setOpen(false); setIssued(null); setError(''); };
  const issue = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const { data, error } = await supabase.functions.invoke('employee-password-reset', {
        body: { action: 'issue', profileId },
      });
      if (error || !data?.code) throw error;
      setIssued(data);
    } catch (cause) {
      setError(await getUserFacingError(cause, 'Chưa nhận được mã. Vui lòng thử cấp lại.'));
    } finally {
      setPending(false);
    }
  };
  return <>
    <button type="button" onClick={() => setOpen(true)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold">Đặt lại mật khẩu</button>
    <ConfirmationDialog open={open} onOpenChange={close} title={`Đặt lại mật khẩu cho ${name}`}
      description={issued
        ? `Chuyển mã riêng cho ${name}. Trong vòng 1 giờ, nhân viên mở “Quên mật khẩu?”, nhập ${issued.email} và mã này để đặt mật khẩu mới.`
        : 'Cấp mã mới sẽ vô hiệu hóa mật khẩu hiện tại và mã đã cấp trước đó. Hãy xác minh người yêu cầu trước khi chuyển mã.'}
      confirmLabel={issued ? 'Đã ghi nhận mã' : 'Cấp mã tạm'} onConfirm={issued ? close : issue}
      isPending={pending} showCancel={!issued}>
      {issued && <input aria-label="Mã đặt lại mật khẩu" readOnly value={issued.code}
        onFocus={event => event.target.select()} className="w-full rounded-lg border px-3 py-2 font-mono text-sm" />}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </ConfirmationDialog>
  </>;
}
