import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon } from 'lucide-react';

const LoginPage = () => {
  const { login, register } = useAuth();
  const { t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    setUsername('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setMessage('');
    setMessageType('');
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setMessage('');
    setMessageType('');
    setLoading(true);

    if (isLogin && (!email || !password)) {
      setMessage(t('login.pleaseEnterEmailPassword'));
      setMessageType('error');
      setLoading(false);
      return;
    }

    if (!isLogin && (!username || !email || !password || !confirmPassword)) {
      setMessage(t('login.pleaseFillAllFields'));
      setMessageType('error');
      setLoading(false);
      return;
    }

    if (!isLogin && password !== confirmPassword) {
      setMessage(t('login.passwordsDoNotMatch'));
      setMessageType('error');
      setLoading(false);
      return;
    }

    if (!isLogin) {
      try {
        const result = await register(username, email, password);
        
        if (result.success) {
          setMessage(t('login.registrationSuccessful'));
          setMessageType('success');
          setTimeout(() => {
            navigate('/');
          }, 1500);
        } else {
          setMessage(result.error);
          setMessageType('error');
        }
      } catch (error) {
        setMessage(`${t('login.registrationFailed')} ${error.message}`);
        setMessageType('error');
      }
    } else {
      try {
        const result = await login(email, password);
        
        if (result.success) {
          setMessage(t('login.loginSuccessful'));
          setMessageType('success');
          setTimeout(() => {
            navigate('/');
          }, 1500);
        } else {
          setMessage(result.error);
          setMessageType('error');
        }
      } catch (error) {
        setMessage(`${t('login.loginFailed')} ${error.message}`);
        setMessageType('error');
      }
    }
    
    setLoading(false);
  };

  const toggleMode = () => {
    setIsLogin(!isLogin);
    resetForm();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 via-white to-health-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 p-4 relative">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="fixed top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs"
      >
        {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
        <span>{isDark ? 'Light' : 'Dark'}</span>
      </button>
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-primary-500 to-health-500 rounded-2xl shadow-lg mb-4">
            <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path>
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-800 font-rajdhani">{t('login.title')}</h1>
          <p className="text-gray-500">{t('login.subtitle')}</p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
          {/* Toggle Header */}
          <div className="flex border-b border-gray-100">
            <button
              onClick={() => setIsLogin(true)}
              className={`flex-1 py-4 text-center font-medium transition-colors ${isLogin ? 'text-primary-600 border-b-2 border-primary-600 bg-primary-50' : 'text-gray-500 hover:text-gray-700'}`}
            >
              {t('login.login')}
            </button>
            <button
              onClick={() => setIsLogin(false)}
              className={`flex-1 py-4 text-center font-medium transition-colors ${!isLogin ? 'text-primary-600 border-b-2 border-primary-600 bg-primary-50' : 'text-gray-500 hover:text-gray-700'}`}
            >
              {t('login.register')}
            </button>
          </div>

          <div className="p-8">
            <h2 className="text-2xl font-semibold text-gray-800 mb-6 text-center">
              {isLogin ? t('login.welcomeBack') : t('login.createAccount')}
            </h2>

            {message && (
              <div className={`p-4 mb-6 rounded-lg text-sm font-medium ${messageType === 'error' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>
                {message}
              </div>
            )}

            <form onSubmit={handleAuth} className="space-y-5">
              {!isLogin && (
                <div>
                  <label className="block text-gray-700 text-sm font-medium mb-2">{t('login.username')}</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
                      </svg>
                    </span>
                    <input
                      type="text"
                      className="input-medical pl-10"
                      placeholder={t('login.enterUsername')}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-gray-700 text-sm font-medium mb-2">
                  {isLogin ? t('login.emailOrUsername') : t('login.emailAddress')}
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207"></path>
                    </svg>
                  </span>
                  <input
                    type={isLogin ? 'text' : 'email'}
                    className="input-medical pl-10"
                    placeholder={isLogin ? 'kush@gmail.com or kush_dutta' : t('login.enterEmail')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete={isLogin ? 'username' : 'email'}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-700 text-sm font-medium mb-2">{t('login.password')}</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                    </svg>
                  </span>
                  <input
                    type="password"
                    className="input-medical pl-10"
                    placeholder={t('login.enterPassword')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              {!isLogin && (
                <div>
                  <label className="block text-gray-700 text-sm font-medium mb-2">{t('login.confirmPassword')}</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
                      </svg>
                    </span>
                    <input
                      type="password"
                      className="input-medical pl-10"
                      placeholder={t('login.confirmYourPassword')}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-primary-500 to-primary-600 text-white font-semibold rounded-lg shadow-button hover:shadow-lg transform hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
              >
                {loading ? (
                  <span className="flex items-center justify-center">
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    {t('login.processing')}
                  </span>
                ) : (
                  isLogin ? t('login.signIn') : t('login.createAccountBtn')
                )}
              </button>
            </form>

            {isLogin && (
              <button
                type="button"
                onClick={() => {
                  setEmail('kush@gmail.com');
                  setPassword('12345678');
                }}
                className="mt-4 w-full py-2 text-sm text-primary-700 bg-primary-50 border border-primary-100 rounded-lg hover:bg-primary-100 transition-colors"
              >
                {t('login.useDemoAccount')}
              </button>
            )}

            <div className="mt-6 text-center">
              <p className="text-gray-500 text-sm">
                {isLogin ? t('login.dontHaveAccount') : t('login.alreadyHaveAccount')}
                <button
                  onClick={toggleMode}
                  className="text-primary-600 hover:text-primary-700 font-semibold transition-colors"
                >
                  {isLogin ? t('login.signUp') : t('login.signInLink')}
                </button>
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="mt-6 text-center text-gray-400 text-xs">
          {t('login.termsOfService')}
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
