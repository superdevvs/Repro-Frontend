  const heroCopy = {
    login: {
      title: 'Log in to your dashboard',
      subtitle: '',
    },
    register: {
      title: 'Create your account',
      subtitle: 'Manage shoots and approvals in one place',
    },
  } as const;

import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { toast } from '@/components/ui/use-toast';
import { motion } from 'framer-motion';
import { UserData, type UserRole } from '@/types/auth';
import { useIsMobile } from '@/hooks/use-mobile';
import { AlertCircle } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import axios from 'axios';
import { Logo } from '@/components/layout/Logo';
import { Eye, EyeOff } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import RegisterForm from './RegisterForm';
import type { RegisterSuccessPayload } from './registerFormModel';
import { API_BASE_URL } from '@/config/env';
import { normalizeEmailHealth } from '@/utils/emailHealth';
import { getLoginReturnPath } from './loginReturn';
import { LISTING_STUDIO_CLAIM_PATH } from '@/lib/listingStudioClaim';


const loginSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email address' }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters' }),
});

type LoginFormValues = z.infer<typeof loginSchema>;

interface LoginFormProps {
  onTabChange?: (tab: string) => void;
}

export function LoginForm({ onTabChange }: LoginFormProps = {}) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const loginReturnPath = getLoginReturnPath(location.search);
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>('login');
  const [registerStep, setRegisterStep] = useState<1 | 2>(1);
  const isMobile = useIsMobile();
  const [loginShowPassword, setLoginShowPassword] = useState(false);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('');
  const [forgotPasswordLoading, setForgotPasswordLoading] = useState(false);
  const [forgotPasswordSent, setForgotPasswordSent] = useState(false);
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');

  useEffect(() => {
    onTabChange?.(activeTab);
  }, [activeTab, onTabChange]);

  const mobileInputClass =
    'bg-slate-900/70 border border-white/10 rounded-2xl px-4 py-3 text-white placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-offset-0 focus:border-transparent';
  const desktopInputClass =
    'border-0 border-b border-border rounded-none focus-visible:ring-0 focus-visible:ring-offset-0 focus:border-primary text-base placeholder:text-muted-foreground dark:bg-white/5 dark:border dark:border-white/10 dark:rounded-xl dark:px-4 dark:py-3 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-cyan-400/40 dark:focus:ring-1 dark:focus:ring-cyan-400/20';
  const inputClass = isMobile ? mobileInputClass : desktopInputClass;

  const mobileTabsListClass = 'flex w-full border-b border-white/15 mb-6 bg-transparent px-0 rounded-none text-white/50';
  const desktopTabsListClass = 'grid grid-cols-2 w-full !bg-transparent border-b border-border dark:border-white/15 mb-4 p-0 h-auto';
  const tabsListClass = isMobile ? mobileTabsListClass : desktopTabsListClass;

  const getTabsTriggerClass = (tab: 'login' | 'register') => {
    if (isMobile) {
      return `relative flex-1 text-center pb-3 text-base font-medium tracking-wide rounded-none px-0 text-white/60 transition-colors data-[state=active]:text-white data-[state=active]:bg-transparent after:absolute after:left-0 after:-bottom-[1px] after:h-0.5 after:w-full after:bg-transparent data-[state=active]:after:bg-gradient-to-r data-[state=active]:after:from-cyan-400 data-[state=active]:after:to-blue-500`;
    }

    return `rounded-none border-b-2 relative bg-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none ${
      activeTab === tab 
        ? 'border-primary text-primary font-medium dark:border-transparent dark:text-white dark:after:absolute dark:after:left-0 dark:after:-bottom-[2px] dark:after:h-0.5 dark:after:w-full dark:after:bg-gradient-to-r dark:after:from-cyan-400 dark:after:to-blue-500' 
        : 'border-transparent text-muted-foreground dark:text-white/50'
    }`;
  };


  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const clearErrors = () => {
    setLoginError(null);
  };

  const normalizeUser = (apiUser: Record<string, unknown>): UserData => ({
    id: String(apiUser?.id ?? ''),
    name: typeof apiUser?.name === 'string' ? apiUser.name : '',
    email: typeof apiUser?.email === 'string' ? apiUser.email : '',
    role:
      apiUser?.role === 'sales_rep'
        ? 'salesRep'
        : typeof apiUser?.role === 'string' ? (apiUser.role as UserRole) : 'client',
    company: typeof apiUser?.company_name === 'string' ? apiUser.company_name : undefined,
    phone: typeof apiUser?.phonenumber === 'string' ? apiUser.phonenumber : undefined,
    avatar: typeof apiUser?.avatar === 'string' ? apiUser.avatar : undefined,
    bio: typeof apiUser?.bio === 'string' ? apiUser.bio : undefined,
    isActive: apiUser?.account_status === 'active',
    // The first dashboard render can precede the background profile refresh.
    // Keep the server's terms, verification and welcome state on this render.
    email_verification: apiUser.email_verification as UserData['email_verification'],
    legal_status: apiUser.legal_status as UserData['legal_status'],
    metadata: {
      city: typeof apiUser?.city === 'string' ? apiUser.city : undefined,
      state: typeof apiUser?.state === 'string' ? apiUser.state : undefined,
      zip: typeof apiUser?.zip === 'string' ? apiUser.zip : undefined,
      country: typeof apiUser?.country === 'string' ? apiUser.country : undefined,
      ...(apiUser.metadata && typeof apiUser.metadata === 'object' && !Array.isArray(apiUser.metadata)
        ? apiUser.metadata : {}),
    },
    email_health: normalizeEmailHealth(apiUser?.email_health),
  });

  const handleRegisterSuccess = ({ user, token }: RegisterSuccessPayload) => {
    login(user, token);
    toast({
      title: 'Account created',
      description:
        loginReturnPath === LISTING_STUDIO_CLAIM_PATH
          ? 'Your account is ready. You can now download your edited photos.'
          : user.email_health?.status && user.email_health.status !== 'verified'
          ? 'You have successfully registered. Check your email to verify your address.'
          : 'You have successfully registered and logged in!',
    });
    navigate(loginReturnPath, { replace: true });
  };

  // Example after login API response
  const handleLogin = async (values: LoginFormValues) => {
    setIsLoginLoading(true);
    clearErrors();

    try {
      const normalizedEmail = values.email.trim().toLowerCase();
      const response = await axios.post<{
        token?: string;
        user?: Record<string, unknown>;
        two_factor_required?: boolean;
        message?: string;
      }>(`${API_BASE_URL}/api/login`, {
        email: normalizedEmail,
        password: values.password,
        two_factor_code: twoFactorRequired ? twoFactorCode : undefined,
      });

      if (response.data.two_factor_required) {
        setTwoFactorRequired(true);
        setTwoFactorCode('');
        setLoginError(null);
        return;
      }

      const { token, user } = response.data;
      if (!token || !user) {
        throw new Error(response.data.message || 'The sign-in response was incomplete.');
      }
      const normalizedUser = normalizeUser(user);

      toast({
        title: 'Success',
        description: 'You have successfully logged in!',
        className: 'login-success-toast',
      });

      login(normalizedUser, token);
      navigate(loginReturnPath, { replace: true });
    } catch (error: unknown) {
      console.error("Login error:", error);
      const message =
        (axios.isAxiosError<{ message?: string }>(error) && error.response?.data?.message) ||
        'Login failed.';
      setLoginError(message);
      toast({
        title: "Login Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsLoginLoading(false);
    }
  };

  useEffect(() => {
    clearErrors();
    setTwoFactorRequired(false);
    setTwoFactorCode('');
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'register') {
      setRegisterStep(1);
    }
  }, [activeTab]);

  const isRegister = activeTab === 'register';
  const desktopFormWidthClass = isRegister ? 'max-w-[42rem]' : 'max-w-md';
  const registerSubtitle =
    registerStep === 1
      ? '1. Profile details and account setup'
      : '2. Alerts, consent, and agreements';
  const heroSubtitle =
    activeTab === 'register'
      ? registerSubtitle
      : heroCopy[activeTab as 'login' | 'register'].subtitle;

  const registerContentClass = isMobile
    ? 'space-y-8 pb-14 pt-1 -mt-1'
    : 'space-y-6 pb-2 pt-0';
  const mobileRegisterPanelHeight = 'calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 1rem)';
  const mobileRegisterPanelStyle = isMobile && isRegister
    ? { height: mobileRegisterPanelHeight, maxHeight: mobileRegisterPanelHeight }
    : undefined;

  return (
    <motion.div
      className={`w-full mx-auto ${isMobile ? 'max-w-none' : desktopFormWidthClass} ${
        isMobile
          ? `${isRegister ? 'rounded-[28px] overflow-hidden' : 'rounded-b-[28px] rounded-t-none'} shadow-[0_24px_60px_rgba(1,3,9,0.68)] bg-[#03060B]`
          : ''
      }`}
      style={mobileRegisterPanelStyle}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Card
        className={`shadow-none ${
          isMobile
            ? `relative ${isRegister ? 'rounded-[26px] h-full overflow-hidden' : 'rounded-b-[26px] rounded-t-none'} border-none bg-gradient-to-b from-[#050815]/85 via-[#050f20]/55 to-[#0b1a36] backdrop-blur-2xl before:content-[''] before:absolute before:inset-x-0 before:top-0 before:h-[46px] before:bg-gradient-to-b before:from-[#050815]/85 before:via-[#050815]/35 before:to-transparent before:pointer-events-none`
            : 'border-none bg-transparent'
        }`}
      >
        <CardContent className={`${isMobile ? `${isRegister ? 'flex min-h-0 h-full flex-col overflow-hidden p-4 sm:p-6' : 'w-full p-4 sm:p-6'} relative z-10` : isRegister ? 'px-0 py-3' : 'p-0'}`}>
          {/* Top header (logo + heading + subtext) */}
          <div className={`${isMobile ? 'text-left mb-5 space-y-2.5' : isRegister ? 'text-center mb-7 pt-2' : 'text-center mb-8'}`}>
            <div className={`h-[34px] mb-4 flex items-center ${isMobile ? 'justify-start mt-[10px]' : 'justify-center'}`}>
              <Logo
                className="h-[34px] w-auto"
                variant={isMobile ? 'light' : 'auto'}
              />
            </div>
            <h1 className={`text-2xl font-semibold ${isMobile ? 'text-white' : ''}`}>
              {heroCopy[activeTab as 'login' | 'register'].title}
            </h1>
            <p className={`text-sm mt-1 ${isMobile ? 'text-slate-300' : 'text-muted-foreground'}`}>
              {heroSubtitle}
            </p>
          </div>

          {/* Tabs styled like design 1 */}
          <Tabs
            defaultValue="login"
            value={activeTab}
            onValueChange={setActiveTab}
            className={
              isMobile
                ? `${isRegister ? 'auth-mobile-tabs flex min-h-0 flex-1 flex-col space-y-0' : 'flex flex-col space-y-0'}`
                : 'space-y-6'
            }
          >
            <TabsList className={tabsListClass}>
              <TabsTrigger
                value="login"
                className={getTabsTriggerClass('login')}
              >
                Log In
              </TabsTrigger>
              <TabsTrigger
                value="register"
                className={getTabsTriggerClass('register')}
              >
                Register
              </TabsTrigger>
            </TabsList>

            {/* Login Form */}
            <TabsContent value="login" className="space-y-6">
              {loginError && (
                <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md flex items-center gap-2 text-destructive text-sm">
                  <AlertCircle size={16} />
                  <span>{loginError}</span>
                </div>
              )}

              <Form {...loginForm}>
                <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-6">
                  {/* Email Field */}
                  <FormField
                    control={loginForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem className="relative">
                        <FormControl>
                          <Input
                            placeholder="Email"
                            {...field}
                            type="email"
                            autoComplete="username"
                            className={inputClass}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Password Field */}
                  <FormField
                    control={loginForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <div className="relative">
                          <FormControl>
                            <Input
                              type={loginShowPassword ? 'text' : 'password'}
                              placeholder="Password"
                              {...field}
                              autoComplete="current-password"
                              className={`${inputClass} pr-10`}
                            />
                          </FormControl>

                          <button
                            type="button"
                            onClick={() => setLoginShowPassword((s) => !s)}
                            aria-label={loginShowPassword ? 'Hide password' : 'Show password'}
                            className={`absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-md transition ${
                              isMobile
                                ? 'text-slate-300 hover:text-white hover:bg-white/5'
                                : 'text-muted-foreground hover:text-primary hover:bg-gray-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {loginShowPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>

                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {twoFactorRequired && (
                    <div className="space-y-2">
                      <p className={`text-sm ${isMobile ? 'text-slate-300' : 'text-muted-foreground'}`}>
                        Enter the 6-digit code from your authenticator app, or a recovery code.
                      </p>
                      <Input
                        type="text"
                        inputMode="text"
                        autoComplete="one-time-code"
                        aria-label="Authenticator or recovery code"
                        placeholder="Authenticator or recovery code"
                        value={twoFactorCode}
                        onChange={(event) => setTwoFactorCode(event.target.value.trimStart().slice(0, 32))}
                        className={`${inputClass} text-center font-mono tracking-wider`}
                        autoFocus
                        required
                      />
                    </div>
                  )}


                  {/* Submit Button */}
                  <Button
                    type="submit"
                    className={`w-full h-12 rounded-full text-base font-semibold mt-2 ${
                      isMobile
                        ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-white shadow-lg shadow-blue-500/30 hover:opacity-90'
                        : 'dark:bg-gradient-to-r dark:from-blue-600 dark:to-cyan-500 dark:text-white dark:shadow-lg dark:shadow-blue-600/25 dark:hover:opacity-90'
                    }`}
                    disabled={isLoginLoading || (twoFactorRequired && !twoFactorCode.trim())}
                  >
                    {isLoginLoading ? (
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 aria-hidden="true" className="h-4 w-4" />
                        <span>Signing in...</span>
                      </div>
                    ) : (
                      twoFactorRequired ? 'Verify & Log In' : 'Log In'
                    )}
                  </Button>

                  <div
                    className="space-y-3 text-center"
                    style={{ marginTop: isMobile ? '1rem' : '1.125rem' }}
                  >
                    {/* Forgot Password Link */}
                    <p className={`text-sm ${isMobile ? 'text-slate-400' : 'text-muted-foreground dark:text-slate-400'}`}>
                      <span
                        onClick={() => {
                          setForgotPasswordOpen(true);
                          setForgotPasswordSent(false);
                          setForgotPasswordEmail('');
                        }}
                        className={`font-medium cursor-pointer hover:underline ${isMobile ? 'text-cyan-300' : 'text-primary dark:text-cyan-400'}`}
                      >
                        Forgot Password? Reset
                      </span>
                    </p>

                    <div className="space-y-2">
                      {/* Register Redirect Text */}
                      <p className={`text-sm ${isMobile ? 'text-slate-400' : 'text-muted-foreground dark:text-slate-400'}`}>
                        No account yet?{' '}
                        <span
                          onClick={() => setActiveTab('register')}
                          className={`font-medium cursor-pointer hover:underline ${isMobile ? 'text-cyan-300' : 'text-primary dark:text-cyan-400'}`}
                        >
                          Register now
                        </span>
                      </p>
                      <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs ${isMobile ? 'text-slate-500' : 'text-muted-foreground/80 dark:text-slate-500'}`}>
                        <Link
                          to="/terms-and-conditions"
                          className={`font-medium hover:underline ${isMobile ? 'text-cyan-300/90' : 'text-primary dark:text-cyan-400'}`}
                        >
                          T&C
                        </Link>
                        <span aria-hidden="true">|</span>
                        <Link
                          to="/privacy-policy"
                          className={`font-medium hover:underline ${isMobile ? 'text-cyan-300/90' : 'text-primary dark:text-cyan-400'}`}
                        >
                          Privacy Policy
                        </Link>
                      </div>
                    </div>
                  </div>
                </form>
              </Form>
            </TabsContent>


            {/* Register Form */}
            <TabsContent value="register" className={`${registerContentClass} ${isMobile ? 'h-full min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1' : ''}`}>
              <div className={isMobile ? 'flex h-full min-h-full flex-col' : ''}>
                <div className={isMobile ? 'flex flex-1 flex-col' : ''}>
                  <RegisterForm
                    onSuccess={handleRegisterSuccess}
                    verificationReturnTo={loginReturnPath}
                    onLogin={(email) => {
                      loginForm.reset({ email, password: '' });
                      setActiveTab('login');
                      window.setTimeout(() => loginForm.setFocus('password'), 0);
                    }}
                    onStepChange={setRegisterStep}
                    isActive={activeTab === 'register'}
                  />
                </div>
                <p
                  className={`text-center text-sm ${isMobile ? 'pt-6 text-slate-400' : 'pt-2 text-muted-foreground dark:text-slate-400'}`}
                >
                  <span
                    onClick={() => setActiveTab('login')}
                    className="text-muted-foreground/70 dark:text-slate-400 font-medium cursor-pointer hover:underline inline-flex items-center"
                  >
                    <span>
                      Go back to{' '}
                      <span className={`${isMobile ? 'text-cyan-300' : 'text-primary dark:text-cyan-400'} font-semibold`}>
                        Login
                      </span>
                    </span>
                  </span>
                </p>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Forgot Password Dialog */}
      <Dialog open={forgotPasswordOpen} onOpenChange={setForgotPasswordOpen}>
        <DialogContent className="sm:max-w-md bg-slate-900 border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-white">Reset Password</DialogTitle>
            <DialogDescription className="text-slate-400">
              Enter your email address and we'll send you a link to reset your password.
            </DialogDescription>
          </DialogHeader>

          {forgotPasswordSent ? (
            <div className="space-y-4 py-4">
              <div className="p-4 rounded-lg bg-green-500/20 border border-green-500/30">
                <p className="text-green-400 text-sm">
                  If your email is registered with us, you will receive a password reset link in your inbox shortly.
                </p>
              </div>
              <Button
                onClick={() => setForgotPasswordOpen(false)}
                className="w-full"
              >
                Close
              </Button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!forgotPasswordEmail.trim()) return;

                setForgotPasswordLoading(true);
                try {
                  const response = await fetch(`${API_BASE_URL}/api/password/forgot`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ email: forgotPasswordEmail }),
                  });

                  // Always show success message for security (don't reveal if email exists)
                  setForgotPasswordSent(true);
                } catch (error) {
                  // Still show success for security
                  setForgotPasswordSent(true);
                } finally {
                  setForgotPasswordLoading(false);
                }
              }}
              className="space-y-4 py-4"
            >
              <div className="space-y-2">
                <Input
                  type="email"
                  placeholder="Enter your email address"
                  value={forgotPasswordEmail}
                  onChange={(e) => setForgotPasswordEmail(e.target.value)}
                  className="bg-slate-800 border-slate-700 text-white"
                  required
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={forgotPasswordLoading || !forgotPasswordEmail.trim()}
              >
                {forgotPasswordLoading ? (
                  <>
                    <Loader2 aria-hidden="true" className="w-4 h-4 mr-2" />
                    Sending...
                  </>
                ) : (
                  'Send Reset Link'
                )}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </motion.div >

  );
}
