import React, { useState } from 'react';
import {
  Lock,
  Key,
  User,
  Mail,
  ArrowRight,
  ShieldCheck,
  Terminal,
  Copy,
  Check,
  HelpCircle,
  Activity,
  Languages
} from 'lucide-react';
import { useDock } from '../../context/DockContext';
import { copyToClipboard } from '../../utils/clipboard';

export default function AuthModal() {
  const {
    lang,
    toggleLang,
    t,
    authLoading,
    setupRequired,
    authenticated,
    smtpConfigured,
    cliResetCommand,
    login,
    setupFirstAdmin,
    showToast
  } = useDock();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  if (authLoading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1117]">
        <div className="flex flex-col items-center gap-3">
          <img src="/docktab.svg?v=2" alt="DockTab" className="w-14 h-14 rounded-full object-contain ring-1 ring-white/15" />
          <span className="text-xs text-[#8B949E] font-medium">{t('DockTab yükleniyor...', 'Loading DockTab...')}</span>
        </div>
      </div>
    );
  }

  if (authenticated && !setupRequired) return null;

  const isSetupWizard = Boolean(setupRequired);
  const resetCmd = cliResetCommand || 'docker exec -it docktab npm run reset-password';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isSetupWizard) {
      if (!username.trim() || username.trim().length < 3) {
        setError(t('Kullanıcı adı en az 3 karakter olmalıdır.', 'Username must be at least 3 characters.'));
        return;
      }
      if (!email.trim() || !email.includes('@')) {
        setError(t('Lütfen geçerli bir e-posta adresi girin.', 'Please enter a valid email address.'));
        return;
      }
      if (password.length < 4) {
        setError(t('Yönetici şifresi en az 4 karakter olmalıdır.', 'Admin password must be at least 4 characters.'));
        return;
      }
      if (password !== confirmPassword) {
        setError(t('Girilen şifreler birbiriyle eşleşmiyor.', 'Entered passwords do not match.'));
        return;
      }

      setLoading(true);
      const res = await setupFirstAdmin({
        username: username.trim(),
        email: email.trim(),
        password
      });
      setLoading(false);
      if (!res.success) setError(res.error);
    } else {
      if (!username.trim() || !password) {
        setError(t('Lütfen kullanıcı adı (veya e-posta) ve şifrenizi girin.', 'Please enter your username (or email) and password.'));
        return;
      }
      setLoading(true);
      const res = await login({
        username: username.trim(),
        password
      });
      setLoading(false);
      if (!res.success) setError(res.error);
    }
  };

  const handleCopyCli = async () => {
    const ok = await copyToClipboard(resetCmd);
    if (ok) {
      setCopiedCmd(true);
      showToast(t('CLI sıfırlama komutu kopyalandı!', 'CLI reset command copied!'), 'success');
      setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1117] overflow-y-auto">
      <button
        type="button"
        onClick={toggleLang}
        title={lang === 'en' ? 'Türkçe diline geç (TR)' : 'Switch to English (EN)'}
        className="fixed top-4 right-4 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161B22] border border-white/[0.08] hover:border-[#5CDD8B] text-xs font-mono font-bold text-[#F0F6FC] transition-colors"
      >
        <Languages size={14} className="text-[#5CDD8B]" />
        <span className={lang === 'en' ? 'text-[#5CDD8B]' : 'text-[#8B949E]'}>EN</span>
        <span className="text-zinc-600">/</span>
        <span className={lang === 'tr' ? 'text-[#5CDD8B]' : 'text-[#8B949E]'}>TR</span>
      </button>

      <div className="w-full max-w-md bg-[#161B22] border border-white/[0.08] rounded p-6 sm:p-8 relative my-auto">
        <div className="text-center mb-6">
          <img
            src="/docktab.svg?v=2"
            alt="DockTab"
            className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-full object-contain mb-3 ring-1 ring-white/15"
          />

          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[11px] font-semibold text-[#5CDD8B] mb-2">
            <ShieldCheck size={12} />
            <span>
              {isSetupWizard
                ? t('İlk Kurulum Sihirbazı', 'Initial Setup Wizard')
                : t('Kapalı Kayıt • Yetkili Girişi', 'Closed Registration • Auth Login')}
            </span>
          </div>

          <h2 className="text-2xl font-bold text-[#F0F6FC]">
            {isSetupWizard ? t('İlk Yöneticiyi Oluştur', 'Create First Administrator') : t('DockTab Giriş', 'DockTab Sign In')}
          </h2>
          <p className="text-xs text-[#8B949E] mt-1.5 leading-relaxed">
            {isSetupWizard
              ? t(
                  'Veritabanında henüz kullanıcı bulunmuyor. İlk Admin hesabınızı oluşturun; bu adımdan sonra dışarıdan kayıt tamamen kapatılacaktır.',
                  'No users found in the database yet. Create your first Admin account; public registration will be permanently closed afterwards.'
                )
              : t(
                  'Devam etmek için yönetici veya tanımlı kullanıcı hesabınızla oturum açın.',
                  'Sign in with your administrator or registered user account to continue.'
                )}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded bg-[#DC3545]/10 border border-[#DC3545]/40 text-[#DC3545] text-xs text-center font-medium">
            {t(error)}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#F0F6FC]">
              {isSetupWizard
                ? t('Kullanıcı Adı', 'Username')
                : t('Kullanıcı Adı veya E-posta', 'Username or Email')}
            </label>
            <div className="relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8B949E]" />
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={
                  isSetupWizard
                    ? t('Örn: admin veya uysal', 'e.g. admin or john')
                    : t('Kullanıcı adınız veya e-posta adresiniz', 'Your username or email address')
                }
                className="w-full bg-[#0B0E14] border border-white/[0.08] rounded pl-10 pr-4 py-2.5 text-sm text-[#F0F6FC] placeholder-[#8B949E] focus:outline-none focus:border-[#5CDD8B]"
              />
            </div>
          </div>

          {isSetupWizard && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#F0F6FC]">
                {t('E-posta Adresi', 'Email Address')}
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8B949E]" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('ornek@mail.com', 'admin@example.com')}
                  className="w-full bg-[#0B0E14] border border-white/[0.08] rounded pl-10 pr-4 py-2.5 text-sm text-[#F0F6FC] placeholder-[#8B949E] focus:outline-none focus:border-[#5CDD8B]"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#F0F6FC]">
              {isSetupWizard ? t('Yönetici Şifresi', 'Admin Password') : t('Şifre', 'Password')}
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8B949E]" />
              <input
                type="password"
                required
                autoComplete={isSetupWizard ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#0B0E14] border border-white/[0.08] rounded pl-10 pr-4 py-2.5 text-sm text-[#F0F6FC] placeholder-[#8B949E] focus:outline-none focus:border-[#5CDD8B]"
              />
            </div>
          </div>

          {isSetupWizard && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#F0F6FC]">{t('Şifre Tekrar', 'Confirm Password')}</label>
              <div className="relative">
                <Key size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8B949E]" />
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#0B0E14] border border-white/[0.08] rounded pl-10 pr-4 py-2.5 text-sm text-[#F0F6FC] placeholder-[#8B949E] focus:outline-none focus:border-[#5CDD8B]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded bg-[#5CDD8B] hover:bg-[#2ECC71] text-[#0E1117] font-bold text-sm flex items-center justify-center gap-2 transition-colors mt-2"
          >
            <span>
              {loading
                ? t('İşleniyor...', 'Processing...')
                : isSetupWizard
                  ? t('İlk Yöneticiyi Oluştur ve Başla', 'Create First Admin & Start')
                  : t('Giriş Yap', 'Sign In')}
            </span>
            <ArrowRight size={16} />
          </button>
        </form>

        {!isSetupWizard && (
          <div className="mt-5 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setShowForgotHelp((v) => !v)}
              className="w-full flex items-center justify-center gap-1.5 text-xs text-[#8B949E] hover:text-[#5CDD8B] font-medium transition-colors"
            >
              <HelpCircle size={14} />
              <span>{t('Şifrenizi mi unuttunuz?', 'Forgot your password?')}</span>
            </button>

            {showForgotHelp && (
              <div className="mt-3 p-3.5 rounded bg-[#0B0E14] border border-white/[0.08] space-y-2.5">
                {!smtpConfigured ? (
                  <>
                    <div className="flex items-center gap-2 text-[#F59E0B] text-xs font-semibold">
                      <Terminal size={14} className="shrink-0" />
                      <span>{t('SMTP Ayarlı Değil • CLI ile Sıfırlama', 'SMTP Not Configured • Reset via CLI')}</span>
                    </div>
                    <p className="text-[11px] text-[#8B949E] leading-relaxed">
                      {t(
                        'E-posta (SMTP) sunucusu tanımlı olmadığı için şifrenizi doğrudan sunucu terminalinizden aşağıdaki komutla sıfırlayabilirsiniz:',
                        'Since an email (SMTP) server is not configured, you can reset your password directly from your server terminal using the command below:'
                      )}
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 bg-[#161B22] border border-white/[0.08] rounded px-3 py-2 font-mono text-[11px] text-[#5CDD8B] overflow-x-auto whitespace-nowrap">
                        {resetCmd}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyCli}
                        title={t('Komutu Kopyala', 'Copy Command')}
                        className="p-2 rounded bg-[#161B22] border border-white/[0.08] hover:bg-white/[0.05] text-[#F0F6FC] shrink-0"
                      >
                        {copiedCmd ? <Check size={14} className="text-[#5CDD8B]" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#F0F6FC]">
                    {t(
                      'Şifre sıfırlama için sistem yöneticinizle iletişime geçin veya sunucu terminalinden şu komutu çalıştırın:',
                      'Contact your system administrator to reset your password or run the following command in your server terminal:'
                    )}{' '}
                    <code className="text-[#5CDD8B] font-mono">{resetCmd}</code>
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
