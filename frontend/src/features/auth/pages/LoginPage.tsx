import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { ROUTES, isSafeReturnTo } from '@/app/router/routes';
import { Button, FormField, Input } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';
import { ROLES, ROLE_HOME, ROLE_LABEL, useAuth, type AuthUser, type Role } from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.infer<typeof loginSchema>;

function useAfterLogin() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (user: AuthUser) => {
    const returnTo = params.get('returnTo');
    navigate(isSafeReturnTo(returnTo) ? returnTo : ROLE_HOME[user.role], { replace: true });
  };
}

export default function LoginPage() {
  const { isAuthenticated, user, isMockAuth } = useAuth();

  if (isAuthenticated && user) return <Navigate to={ROLE_HOME[user.role]} replace />;

  return (
    <div className="flex flex-col gap-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Sign in to Fitora</h1>
        <p className="mt-1 text-sm text-muted">Welcome back — manage your gym in one place.</p>
      </div>
      {isMockAuth ? <MockRolePicker /> : <LoginForm />}
    </div>
  );
}

function LoginForm() {
  const { login } = useAuth();
  const afterLogin = useAfterLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      afterLogin(await login(values));
    } catch (error) {
      if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
    }
  });

  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
      {formError && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <FormField label="Email" error={errors.email?.message} required>
        <Input type="email" autoComplete="email" {...register('email')} />
      </FormField>
      <FormField label="Password" error={errors.password?.message} required>
        <Input type="password" autoComplete="current-password" {...register('password')} />
      </FormField>
      <div className="flex justify-end">
        <Link
          to={ROUTES.auth.forgotPassword}
          className="text-sm font-medium text-brand-primary hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      <Button type="submit" fullWidth loading={isSubmitting}>
        Sign in
      </Button>
    </form>
  );
}

/** DEV ONLY (VITE_MOCK_AUTH=true): pick a role to preview each layout. */
function MockRolePicker() {
  const { login } = useAuth();
  const afterLogin = useAfterLogin();

  async function pick(role: Role) {
    afterLogin(await login({ mockRole: role }));
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 w-full rounded-lg bg-warning-subtle px-3 py-2 text-center text-xs font-medium text-warning">
        Mock auth (dev only) — choose a role to sign in as
      </legend>
      {ROLES.map((role) => (
        <Button key={role} variant="secondary" fullWidth onClick={() => void pick(role)}>
          {ROLE_LABEL[role]}
        </Button>
      ))}
    </fieldset>
  );
}
