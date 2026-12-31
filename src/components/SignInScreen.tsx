import { AlertCircle, Loader2 } from 'lucide-react';
import { ALLOWED_EMAILS } from '../lib/auth';

interface SignInScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export function SignInScreen({ onSignIn, isSigningIn, notice }: SignInScreenProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Rekap Mengajar
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Masuk dengan akun Google Dinus Anda untuk membaca langsung tab{' '}
            <span className="font-medium text-slate-900">JADWAL I</span>,{' '}
            <span className="font-medium text-slate-900">JADWAL II</span>, dan{' '}
            <span className="font-medium text-slate-900">JADWAL III</span> dari{' '}
            <span className="font-medium text-slate-900">Google Sheets</span> internal (akses baca
            saja) lalu merincinya menjadi tabel rekap mengajar.
          </p>
        </div>

        {notice && (
          <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        <div className="flex flex-col items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="gsi-material-button w-full"
          >
            <div className="gsi-material-button-state" />
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                {isSigningIn ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600" aria-hidden="true" />
                ) : (
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                )}
              </div>
              <span className="gsi-material-button-contents">
                {isSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
              </span>
            </div>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-1.5">
          <p className="text-xs font-medium text-slate-700">
            Akses dibatasi untuk akun terdaftar:
          </p>
          <ul className="text-xs font-mono text-slate-500 space-y-0.5">
            {ALLOWED_EMAILS.map((email) => (
              <li key={email}>{email}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
