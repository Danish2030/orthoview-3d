import React, { useId, useState } from 'react';
import { X, ArrowRight, User, Mail, GraduationCap, Compass, Sparkles } from 'lucide-react';
import { ThemeMode, UserProfile } from '../types';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { AuthProvider, localAuthProvider, makeProfileInitials } from '../services/providers';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSelectProfile: (user: UserProfile) => void;
  contextMessage?: string;
  authProvider?: AuthProvider;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  theme,
  onSelectProfile,
  contextMessage,
  authProvider = localAuthProvider,
}) => {
  const isDark = theme === 'blueprint';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [branch, setBranch] = useState('B.Tech Engineering');
  const [error, setError] = useState('');
  const baseId = useId();
  const dialogRef = useFocusTrap(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (!cleanName && !cleanEmail) {
      setError('Enter your display name (or click Continue as Guest below).');
      return;
    }

    const derivedName =
      cleanName ||
      cleanEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    const profile = authProvider.saveProfile({
      name: derivedName,
      email: cleanEmail,
      branch: branch.trim() || 'B.Tech Engineering',
      initials: makeProfileInitials(derivedName),
    });
    setError('');
    onSelectProfile(profile);
    onClose();
  };

  const handleGuestContinue = () => {
    const guest = authProvider.createGuestProfile();
    setError('');
    onSelectProfile(guest);
    onClose();
  };

  const handleDemoProfile = () => {
    const demo = authProvider.createDemoProfile();
    setError('');
    onSelectProfile(demo);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 select-text">
      <button
        type="button"
        aria-label="Close profile dialog"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-md border-0 p-0 cursor-default"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="VectorDesk Local Profile"
        tabIndex={-1}
        className={`relative z-10 w-full max-w-md rounded-[28px] overflow-hidden border shadow-2xl focus:outline-none ${
          isDark
            ? 'bg-[#111114]/95 border-white/15 text-[#f4f4f6]'
            : 'bg-white/95 border-black/10 text-[#0d0d10]'
        }`}
      >
        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border border-current/15 opacity-75 mb-3">
                <User className="w-3 h-3" />
                <span>Local Browser Profile</span>
              </div>
              <h2 className="text-xl font-semibold tracking-[-0.025em]">Create Profile</h2>
              <p
                className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}
              >
                {contextMessage ||
                  'Customize your name and department for drawing title blocks and saved workspace sheets. Stored locally in your browser only — no account or password needed.'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close profile dialog"
              onClick={onClose}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                isDark ? 'hover:bg-white/10 text-zinc-400' : 'hover:bg-black/5 text-zinc-500'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label htmlFor={`${baseId}-name`} className="text-[11px] font-medium opacity-75">
                Display Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45" />
                <input
                  id={`${baseId}-name`}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-2xl glass-input"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${baseId}-branch`} className="text-[11px] font-medium opacity-75">
                Department / Firm
              </label>
              <div className="relative">
                <GraduationCap className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45" />
                <input
                  id={`${baseId}-branch`}
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="e.g. B.Tech Civil Engineering"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-2xl glass-input"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${baseId}-email`} className="text-[11px] font-medium opacity-75">
                Contact / Roll ID (optional)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45" />
                <input
                  id={`${baseId}-email`}
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional label for title block"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-2xl glass-input"
                />
              </div>
            </div>

            {error && <div className="text-[11px] text-rose-500 font-medium">{error}</div>}

            <button
              type="submit"
              className={`w-full py-3 rounded-full text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                isDark
                  ? 'bg-white text-black hover:bg-zinc-200'
                  : 'bg-[#0d0d10] text-white hover:bg-zinc-800'
              }`}
            >
              <span>Create Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-current/10" />
            <span className="px-3 text-[10px] uppercase tracking-widest opacity-45">or</span>
            <div className="flex-grow border-t border-current/10" />
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleGuestContinue}
              className="w-full py-2.5 rounded-full text-xs font-medium glass-pill flex items-center justify-center gap-2 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Continue as Guest</span>
            </button>

            <button
              type="button"
              onClick={handleDemoProfile}
              className="w-full py-2 rounded-full text-[11px] opacity-80 hover:opacity-100 glass-pill flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Load Demo Profile (Sample Data Only)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
