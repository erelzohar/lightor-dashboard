import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { MailWarning, LogOut, CheckCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import Button from '../ui/Button';
import EmailCodeForm from './EmailCodeForm';

/**
 * The verified-email gate (LT-009).
 *
 * Until now an unverified account got a dismissible banner and full access,
 * forever. This replaces the dashboard outright once the grace window (see
 * ProtectedRoute) has passed: verify, or resend and verify, or leave. The
 * "I've verified" button re-reads /auth/me, so verifying in another tab
 * unlocks this one without a reload. LT-746: the code from the email works
 * here too (EmailCodeForm, which also sends a new code and link).
 */
const VerifyEmailGate: React.FC = () => {
  const { auth, refreshUser, logout } = useAuth();
  const { direction } = useTheme();
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    const user = await refreshUser();
    setChecking(false);
    if (!user?.isVerified) {
      toast(t('verifyGate.stillUnverified'), { icon: '✉️' });
    }
    // A verified user re-renders ProtectedRoute, which drops this gate.
  };

  return (
    <div
      className={`min-h-screen flex flex-col items-center justify-center p-4 bg-light-bg dark:bg-dark-bg transition-colors duration-200 ${
        direction === 'rtl' ? 'rtl-dir' : 'ltr-dir'
      }`}
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="max-w-md w-full text-center space-y-6 p-8 rounded-3xl bg-light-surface dark:bg-dark-surface border border-gray-200 dark:border-gray-700 shadow-sm"
      >
        <div className="mx-auto w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
          <MailWarning className="w-7 h-7 text-amber-600 dark:text-amber-400" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-light-text dark:text-dark-text">
            {t('verifyGate.title')}
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {t('verifyGate.desc', { email: auth.user?.email })}
          </p>
        </div>

        {/* LT-746: the code from the same email; it holds the one "new code" button. */}
        <div className="space-y-2 text-start">
          <p className="text-sm text-center text-gray-600 dark:text-gray-300">{t('verifyGate.codeHint')}</p>
          {auth.user?.email && <EmailCodeForm email={auth.user.email} tone="theme" />}
        </div>

        <div className="space-y-3">
          <Button variant="outline" onClick={handleCheck} disabled={checking} className="w-full">
            <CheckCircle size={16} className={checking ? 'animate-spin' : ''} />
            {t('verifyGate.iVerified')}
          </Button>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
          >
            <LogOut size={15} />
            {t('verifyGate.signOut')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default VerifyEmailGate;
