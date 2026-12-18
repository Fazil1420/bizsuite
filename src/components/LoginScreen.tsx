import { ShieldCheck, WifiOff } from 'lucide-react';

interface LoginScreenProps {
  onGoogleLogin: () => void;
  onContinueOffline: () => void;
  error: string | null;
}

export default function LoginScreen({
  onGoogleLogin,
  onContinueOffline,
  error,
}: LoginScreenProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm glass-surface rounded-3xl p-6 md:p-8 text-center space-y-6">
        <div className="space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl glass-icon-active text-white flex items-center justify-center">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-extrabold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
            BizSuite Tools
          </h1>
          <p className="text-xs text-slate-500">
            Offline Billing, GST Accounting &amp; Stock Manager
          </p>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-600">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={onGoogleLogin}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-xs flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-800 transition"
          >
            <img
              src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
              alt="Google"
              className="w-5 h-5"
            />
            Continue with Google
          </button>

          <button
            type="button"
            onClick={onContinueOffline}
            className="w-full py-2.5 px-4 bg-slate-100/80 hover:bg-slate-200/80 rounded-xl flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 transition"
          >
            <WifiOff className="w-4 h-4" />
            Skip &amp; Use Offline
          </button>
        </div>

        <p className="text-[11px] text-slate-400">
          Your bills and accounts stay stored safely on your device.
        </p>
      </div>
    </div>
  );
}