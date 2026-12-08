import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { getUserFacingError } from '../lib/userFacingError';

const secondaryButtonClass = 'flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#173f37] bg-white px-4 py-3 text-sm font-bold text-[#173f37] hover:bg-emerald-50';

export const ResetPasswordPage: React.FC = () => {
  const location = useLocation();
  const tokenHash = new URLSearchParams(location.search).get('token_hash') ?? '';
  const isRequestPage = location.pathname === '/auth/forgot-password' && !tokenHash;
  const [requestSent, setRequestSent] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  useEffect(() => setRequestSent(false), [location.pathname]);

  const requestEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      const { error } = await supabase.functions.invoke('employee-password-reset', { body: { action: 'request', email: email.trim() } });
      if (error) throw error;
      setRequestSent(true);
    } catch (error) {
      setError(await getUserFacingError(error, 'Không thể gửi yêu cầu. Vui lòng thử lại.'));
    } finally {
      setIsSaving(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Mật khẩu mới cần ít nhất 8 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    setIsSaving(true);
    try {
      const { error } = await supabase.functions.invoke('employee-password-reset', {
        body: tokenHash
          ? { action: 'confirm', tokenHash, password }
          : { action: 'redeem', email: email.trim(), code: code.trim(), password },
      });
      if (error) throw error;
      setPassword('');
      setConfirmPassword('');
      setCode('');
      setIsComplete(true);
    } catch (error) {
      setError(await getUserFacingError(error, 'Không thể cập nhật mật khẩu. Vui lòng thử lại.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (isComplete) {
    return (
      <AuthFrame title="Đã đổi mật khẩu">
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <p>Mật khẩu đã được cập nhật. Hãy đăng nhập lại bằng mật khẩu mới.</p>
            </div>
          </div>
          <Link to="/login" className="flex items-center justify-center gap-2 rounded-xl bg-[#173f37] px-4 py-3 text-sm font-bold text-white hover:bg-[#0f302a]">
            <ArrowLeft className="h-4 w-4" />
            Về trang đăng nhập
          </Link>
        </div>
      </AuthFrame>
    );
  }

  if (isRequestPage) {
    return (
      <AuthFrame title="Quên mật khẩu">
        {requestSent ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
            Nếu email này có tài khoản đang hoạt động, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu trong ít phút. Hãy kiểm tra cả hộp thư rác.
          </p>
        ) : (
          <form onSubmit={requestEmail} className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">Nhập email đăng nhập, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.</p>
            <label className="block text-xs font-bold">Email đăng nhập
              <input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border p-3" />
            </label>
            {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">{error}</p>}
            <button type="submit" disabled={isSaving} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#173f37] px-4 py-3 text-sm font-bold text-white hover:bg-[#0f302a] disabled:cursor-not-allowed disabled:opacity-60">
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSaving ? 'Đang gửi...' : 'Gửi liên kết đặt lại'}
            </button>
            <div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />hoặc<span className="h-px flex-1 bg-slate-200" /></div>
            <Link to="/auth/reset-password" className={secondaryButtonClass}><KeyRound className="h-4 w-4" />Tôi có mã tạm do Admin cấp</Link>
          </form>
        )}
        <Link to="/login" className="mt-4 block text-center text-sm">Về trang đăng nhập</Link>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Đặt lại mật khẩu">
      <p className="text-sm leading-6 text-slate-600">
        {tokenHash ? 'Nhập mật khẩu mới cho tài khoản của bạn.' : 'Liên hệ Admin công ty để nhận mã tạm. Nhập mã trong vòng 8 giờ để đặt mật khẩu mới.'}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {!tokenHash && (
          <>
            <label className="block text-xs font-bold">Email đăng nhập
              <input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border p-3" />
            </label>
            <label className="block text-xs font-bold">Mã tạm do Admin cấp
              <input required autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} value={code} onChange={e => setCode(e.target.value)} className="mt-1 w-full rounded-xl border p-3" />
            </label>
          </>
        )}
        <PasswordField label="Mật khẩu mới" value={password} show={showPasswords} onChange={setPassword} onToggle={() => setShowPasswords((value) => !value)} />
        <PasswordField label="Xác nhận mật khẩu mới" value={confirmPassword} show={showPasswords} onChange={setConfirmPassword} onToggle={() => setShowPasswords((value) => !value)} />
        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">{error}</p>}
        <button type="submit" disabled={isSaving} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#173f37] px-4 py-3 text-sm font-bold text-white hover:bg-[#0f302a] disabled:cursor-not-allowed disabled:opacity-60">
          {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
          {isSaving ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
        </button>
      </form>
      <Link to="/auth/forgot-password" className={`${secondaryButtonClass} mt-3`}>
        <Mail className="h-4 w-4" />{tokenHash ? 'Yêu cầu liên kết mới' : 'Nhận liên kết đặt lại qua email'}
      </Link>
      <Link to="/login" className="mt-4 block text-center text-sm">Về trang đăng nhập</Link>
    </AuthFrame>
  );
};

const PasswordField: React.FC<{ label: string; value: string; show: boolean; onChange: (value: string) => void; onToggle: () => void }> = ({ label, value, show, onChange, onToggle }) => (
  <label className="block text-xs font-bold text-slate-700">
    <span className="mb-1.5 block">{label}</span>
    <span className="relative block">
      <input value={value} onChange={(event) => onChange(event.target.value)} type={show ? 'text' : 'password'} autoComplete="new-password" required className="w-full rounded-xl border border-slate-300 px-3 py-3 pr-11 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15" />
      <button type="button" onClick={onToggle} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </span>
  </label>
);

const AuthFrame: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
    <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl sm:p-8">
      <ShieldCheck className="h-9 w-9 text-emerald-700" />
      <h1 className="mt-4 text-2xl font-black text-slate-900">{title}</h1>
      <div className="mt-3 text-slate-600">{children}</div>
      <p className="mt-6 text-[11px] text-slate-500">TL Concepts HR Portal</p>
    </section>
  </main>
);
