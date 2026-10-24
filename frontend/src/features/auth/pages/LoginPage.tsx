import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, ChevronDown, Landmark, Lock, Mail } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { ROUTES, isSafeReturnTo } from '@/app/router/routes';
import { Button, FormField } from '@/components/ui';
import { applyFieldErrors } from '@/lib/api/errors';
import { ROLES, ROLE_HOME, ROLE_LABEL, useAuth, type AuthUser, type Role } from '@/lib/auth';
import { cn } from '@/lib/utils/cn';

import { AuthHeading } from '../components/AuthHeading';
import { AuthLink } from '../components/AuthLink';
import { FormAlert } from '../components/FormAlert';
import { IconInput } from '../components/IconInput';
import { PasswordInput } from '../components/PasswordInput';
import { loginErrorMessage, type ErrorMessage } from '../loginErrors';
import { PLATFORM_PARAM, readRememberedSlug, rememberSlug } from '../tenantSlug';

const credentials = {
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
};

const gymLoginSchema = z.object({
  tenantSlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Gym ID is required')
    .regex(/^[a-z0-9-]+$/, 'Use letters, numbers and dashes only'),
  ...credentials,
});

const platformLoginSchema = z.object({ tenantSlug: z.string().optional(), ...credentials });

type LoginValues = z.infer<typeof platformLoginSchema>;

/** Where a signed-in user goes from here: a safe returnTo, else their role's home. */
function useDestination() {
  const [params] = useSearchParams();
  return (user: AuthUser) => {
    const returnTo = params.get('returnTo');
    return isSafeReturnTo(returnTo) ? returnTo : ROLE_HOME[user.role];
  };
}

function useAfterLogin() {
  const navigate = useNavigate();
  const destination = useDestination();
  return (user: AuthUser) => navigate(destination(user), { replace: true });
}

/** Same URL with ?platform=1 toggled, keeping returnTo. */
function usePlatformToggle() {
  const [params] = useSearchParams();
  const platform = params.get(PLATFORM_PARAM) === '1';
  const next = new URLSearchParams(params);
  if (platform) next.delete(PLATFORM_PARAM);
  else next.set(PLATFORM_PARAM, '1');
  const query = next.toString();
  return { platform, toggleHref: `${ROUTES.auth.login}${query ? `?${query}` : ''}` };
}

/** Thin rule with an optional centred label; decorative. */
function Divider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3" aria-hidden>
      <span className="h-px flex-1 bg-carbon-700" />
      <span className="text-xs font-medium uppercase tracking-wide text-carbon-400">{label}</span>
      <span className="h-px flex-1 bg-carbon-700" />
    </div>
  );
}

export default function LoginPage() {
  const { isAuthenticated, user, isMockAuth } = useAuth();
  const { platform, toggleHref } = usePlatformToggle();
  const destination = useDestination();
  const headingId = useId();

  // Must match useAfterLogin: right after sign-in both run, and a different
  // target here would race the (lazy, still loading) returnTo navigation.
  if (isAuthenticated && user) return <Navigate to={destination(user)} replace />;

  return (
    <div className="flex flex-col gap-3">
      <AuthHeading
        id={headingId}
        title={platform ? 'Platform admin sign in' : 'Sign in to Fitora'}
        srOnlyTitle={!platform}
        description={
          platform ? 'Fitora operators only.' : 'Welcome back — manage your gym in one place.'
        }
      />
      <LoginForm key={String(platform)} labelledBy={headingId} />
      <Divider label="Or" />
      <p className="-mt-1 text-center">
        <AuthLink to={toggleHref}>
          {platform ? 'Gym staff or member? Sign in here' : 'Platform admin? Sign in'}
        </AuthLink>
      </p>
      {isMockAuth && <DevSignIn />}
    </div>
  );
}

function LoginForm({ labelledBy }: { labelledBy: string }) {
  const { login } = useAuth();
  const afterLogin = useAfterLogin();
  const { platform } = usePlatformToggle();
  const [formError, setFormError] = useState<ErrorMessage | null>(null);
  const schema = platform ? platformLoginSchema : gymLoginSchema;
  const defaultValues = useMemo(
    () => ({ tenantSlug: platform ? '' : readRememberedSlug(), email: '', password: '' }),
    [platform],
  );
  const form = useForm<LoginValues>({ resolver: zodResolver(schema), defaultValues });
  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors, isSubmitting },
  } = form;

  const onSubmit = handleSubmit(async ({ tenantSlug, email, password }) => {
    setFormError(null);
    try {
      const user = await login(platform ? { email, password } : { tenantSlug, email, password });
      if (!platform && tenantSlug) rememberSlug(tenantSlug);
      afterLogin(user);
    } catch (error) {
      if (applyFieldErrors(form, error)) return;
      resetField('password');
      setFormError(loginErrorMessage(error, platform));
    }
  });

  const forgotHref = platform
    ? `${ROUTES.auth.forgotPassword}?${PLATFORM_PARAM}=1`
    : ROUTES.auth.forgotPassword;

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      noValidate
      aria-labelledby={labelledBy}
      className="flex flex-col gap-3"
    >
      {formError && <FormAlert title={formError.title}>{formError.detail}</FormAlert>}
      {!platform && (
        <FormField
          label="Gym ID"
          hint="From your welcome email, e.g. powerhouse-colombo"
          error={errors.tenantSlug?.message}
          required
        >
          <IconInput
            icon={Landmark}
            placeholder="Enter your gym ID"
            autoComplete="organization"
            spellCheck={false}
            {...register('tenantSlug')}
          />
        </FormField>
      )}
      <FormField label="Email" error={errors.email?.message} required>
        <IconInput
          icon={Mail}
          type="email"
          placeholder="you@domain.com"
          autoComplete="email"
          {...register('email')}
        />
      </FormField>
      <FormField label="Password" error={errors.password?.message} required>
        <PasswordInput
          icon={Lock}
          placeholder="Enter your password"
          autoComplete="current-password"
          {...register('password')}
        />
      </FormField>
      <div className="-mt-1 flex justify-end">
        <AuthLink to={forgotHref}>Forgot password?</AuthLink>
      </div>
      <Button
        type="submit"
        className="h-11"
        fullWidth
        loading={isSubmitting}
        rightIcon={<ArrowRight className="h-4 w-4" aria-hidden />}
      >
        Sign in
      </Button>
    </form>
  );
}

/**
 * DEV ONLY (VITE_MOCK_AUTH=true): sign in as any role to preview each layout.
 * Collapsed by default so the login card still fits one desktop screen.
 */
function DevSignIn() {
  const { login } = useAuth();
  const afterLogin = useAfterLogin();
  const [open, setOpen] = useState(false);
  const panelId = useId();

  async function pick(role: Role) {
    afterLogin(await login({ mockRole: role }));
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'mx-auto flex items-center gap-1 rounded text-xs font-medium text-carbon-400 hover:text-white',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-carbon-900',
        )}
      >
        Dev sign-in
        <ChevronDown
          className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      <fieldset id={panelId} hidden={!open} className="flex-col gap-2 [&:not([hidden])]:flex">
        <legend className="sr-only">Dev sign-in</legend>
        <p className="text-center text-xs text-warning-subtle">Mock auth, dev only: pick a role.</p>
        <div className="grid grid-cols-3 gap-2">
          {ROLES.map((role) => (
            <Button
              key={role}
              variant="secondary"
              size="sm"
              onClick={() => void pick(role)}
              className="border-carbon-700 bg-transparent text-carbon-100 hover:bg-carbon-800"
            >
              {ROLE_LABEL[role]}
            </Button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
