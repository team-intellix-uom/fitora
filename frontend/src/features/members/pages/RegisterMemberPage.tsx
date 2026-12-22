import { zodResolver } from '@hookform/resolvers/zod';
import { Check, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { FormProvider, useForm, type FieldErrors, type Resolver } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import { Button, Card, CardBody, CardFooter, buttonVariants, toast } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, toApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { cn } from '@/lib/utils/cn';

import {
  findArchivedMemberById,
  useRegisterMemberMutation,
  useRestoreArchivedMemberMutation,
  useUploadMemberPhotoMutation,
} from '../api';
import { ArchivedMatchDialog } from '../components/registration/ArchivedMatchDialog';
import { ContactStep } from '../components/registration/ContactStep';
import { EmergencyContactsStep } from '../components/registration/EmergencyContactsStep';
import { HealthWarningsStep } from '../components/registration/HealthWarningsStep';
import { IdentityStep } from '../components/registration/IdentityStep';
import { PersonalStep } from '../components/registration/PersonalStep';
import { ReviewStep } from '../components/registration/ReviewStep';
import { REVIEW_STEP, STEPS, stepOfField } from '../components/registration/steps';
import { memberFullName } from '../display';
import { memberProfilePath } from '../paths';
import {
  emptyRegistration,
  registrationSchema,
  toRegisterRequest,
  type RegistrationInput,
  type RegistrationValues,
} from '../registration';
import type { Member } from '../types';
import { useAllowedBranches } from '../useAllowedBranches';

interface Registered {
  member: Member;
  photoFailed: boolean;
}

/** An archived member with the entered ID, waiting for the user's choice. */
interface ArchivedMatch {
  member: Member;
  values: RegistrationValues;
  error: string | null;
  restoreBlocked: boolean;
}

/** The earliest step that has a validation error. */
function firstStepWithError(errors: FieldErrors<RegistrationInput>): number {
  return Math.min(REVIEW_STEP, ...Object.keys(errors).map(stepOfField));
}

export default function RegisterMemberPage() {
  // Staff may register members only in branches they can act in.
  const { branches: allowedBranches, defaultBranchId } = useAllowedBranches();

  const form = useForm<RegistrationInput, unknown, RegistrationValues>({
    // @hookform/resolvers 3.x types the resolver by the schema's input only; the
    // output (enums narrowed, empty optionals as null) is RegistrationValues.
    resolver: zodResolver(registrationSchema) as Resolver<
      RegistrationInput,
      unknown,
      RegistrationValues
    >,
    defaultValues: emptyRegistration(defaultBranchId),
    mode: 'onTouched',
  });
  const registerMember = useRegisterMemberMutation();
  const uploadPhoto = useUploadMemberPhotoMutation();

  const [step, setStep] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [photo, setPhoto] = useState<File | null>(null);
  const [registered, setRegistered] = useState<Registered | null>(null);
  const [match, setMatch] = useState<ArchivedMatch | null>(null);
  const [registeringNew, setRegisteringNew] = useState(false);
  const restoreArchived = useRestoreArchivedMemberMutation();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Move focus to the step heading after navigating, so keyboard and screen
  // reader users land on the new step (not on mount).
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navigated = useRef(false);
  useEffect(() => {
    if (navigated.current) headingRef.current?.focus();
  }, [step, registered]);

  function goTo(index: number) {
    navigated.current = true;
    setStep(index);
    setFurthest((f) => Math.max(f, index));
  }

  async function next() {
    const current = STEPS[step];
    if (!current) return;
    const valid = await form.trigger([...current.fields], { shouldFocus: true });
    if (valid) goTo(step + 1);
  }

  function showServerError(error: unknown) {
    const err = toApiError(error);
    if (err.code === 'ID_NUMBER_ALREADY_EXISTS') {
      form.setError('idNumber', {
        type: 'server',
        message: 'Another member is already registered with this ID. Search for them first.',
      });
      goTo(stepOfField('idNumber'));
    } else if (err.code === 'EMAIL_ALREADY_EXISTS') {
      form.setError('email', {
        type: 'server',
        message: 'An account already uses this email. Use another one or turn off portal access.',
      });
      goTo(stepOfField('email'));
    } else if (applyFieldErrors(form, err)) {
      goTo(Math.min(...err.fieldErrors.map((fe) => stepOfField(fe.field))));
    } else {
      toast.error(getErrorMessage(err));
    }
  }

  async function doRegister(values: RegistrationValues) {
    let member: Member;
    try {
      member = await registerMember.mutateAsync(toRegisterRequest(values));
    } catch (error) {
      showServerError(error);
      return;
    }
    let photoFailed = false;
    if (photo) {
      try {
        await uploadPhoto.mutateAsync({ id: member.id, file: photo });
      } catch {
        photoFailed = true;
      }
    }
    toast.success(`${memberFullName(member)} registered as ${member.memberNumber}`);
    navigated.current = true;
    setRegistered({ member, photoFailed });
  }

  const submit = form.handleSubmit(
    async (values) => {
      // A returning member should be restored, not registered twice. The lookup
      // is a convenience: if it fails, register as usual.
      let archived: Member | null = null;
      try {
        archived = await findArchivedMemberById(values.idType, values.idNumber, {
          allBranches: user?.role === 'OWNER',
        });
      } catch {
        archived = null;
      }
      if (archived) {
        setMatch({ member: archived, values, error: null, restoreBlocked: false });
        return;
      }
      await doRegister(values);
    },
    (errors) => goTo(firstStepWithError(errors)),
  );

  async function restoreMatch() {
    if (!match) return;
    const { member } = match;
    try {
      const restored = await restoreArchived.mutateAsync(member.id);
      toast.success(`${memberFullName(restored)} restored as ${restored.memberNumber}`);
      navigate(memberProfilePath(restored.id));
    } catch (error) {
      const err = toApiError(error);
      const clash = err.code === 'ID_NUMBER_ALREADY_EXISTS';
      setMatch({
        ...match,
        restoreBlocked: clash,
        error: clash
          ? `${member.memberNumber} can't be restored: another active member is now registered with this ID. Find that member in the members list instead.`
          : getErrorMessage(err),
      });
    }
  }

  async function registerInstead() {
    if (!match) return;
    const { values } = match;
    setMatch(null);
    setRegisteringNew(true);
    try {
      await doRegister(values);
    } finally {
      setRegisteringNew(false);
    }
  }

  function startOver() {
    form.reset(emptyRegistration(defaultBranchId));
    setPhoto(null);
    setStep(0);
    setFurthest(0);
    setRegistered(null);
  }

  if (registered) {
    return (
      <>
        <PageHeader title="Register member" />
        <RegisteredCard registered={registered} headingRef={headingRef} onAnother={startOver} />
      </>
    );
  }

  const current = STEPS[step] ?? STEPS[0];
  const isReview = step === REVIEW_STEP;
  const busy = form.formState.isSubmitting || registeringNew;

  return (
    <>
      <PageHeader
        title="Register member"
        description="Add a new member in a few steps. Nothing is saved until you register on the last step."
        actions={
          <Link to={ROUTES.app.members} className={buttonVariants({ variant: 'secondary' })}>
            Cancel
          </Link>
        }
      />

      <nav aria-label="Registration steps" className="mb-6">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((s, i) => {
            const done = i < step;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={i === step ? 'step' : undefined}
                  disabled={i > furthest || busy}
                  onClick={() => goTo(i)}
                  className={cn(
                    'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
                    'disabled:cursor-not-allowed disabled:opacity-60',
                    i === step
                      ? 'border-brand-primary bg-brand-subtle font-medium text-brand-primary'
                      : 'border-border bg-surface text-carbon-700 hover:bg-carbon-50',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-full text-xs',
                      done ? 'bg-brand-primary text-white' : 'bg-carbon-100 text-carbon-700',
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : i + 1}
                  </span>
                  {s.title}
                  {done && <span className="sr-only"> (done)</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <FormProvider {...form}>
        <form
          noValidate
          aria-labelledby="registration-step-title"
          onSubmit={(e) => {
            e.preventDefault();
            // Enter on an earlier step means "Next", never "register".
            if (isReview) void submit();
            else void next();
          }}
        >
          <Card>
            <div className="border-b border-border p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                Step {step + 1} of {STEPS.length}
              </p>
              <h2
                id="registration-step-title"
                ref={headingRef}
                tabIndex={-1}
                className="text-lg font-semibold text-carbon-900 focus:outline-none"
              >
                {current.title}
              </h2>
              <p className="mt-1 text-sm text-muted">{current.description}</p>
            </div>

            <CardBody>
              {current.id === 'personal' && <PersonalStep branches={allowedBranches} />}
              {current.id === 'contact' && <ContactStep />}
              {current.id === 'emergency' && <EmergencyContactsStep />}
              {current.id === 'health' && <HealthWarningsStep />}
              {current.id === 'identity' && <IdentityStep photo={photo} onPhotoChange={setPhoto} />}
              {current.id === 'review' && (
                <ReviewStep branches={allowedBranches} photo={photo} onEdit={goTo} />
              )}
            </CardBody>

            <CardFooter className="justify-between">
              <Button
                type="button"
                variant="secondary"
                leftIcon={<ChevronLeft aria-hidden="true" className="h-4 w-4" />}
                disabled={step === 0 || busy}
                onClick={() => goTo(step - 1)}
              >
                Back
              </Button>
              {isReview ? (
                <Button type="submit" loading={busy}>
                  Register member
                </Button>
              ) : (
                <Button
                  type="submit"
                  rightIcon={<ChevronRight aria-hidden="true" className="h-4 w-4" />}
                >
                  Next
                </Button>
              )}
            </CardFooter>
          </Card>
        </form>
      </FormProvider>

      <ArchivedMatchDialog
        match={match?.member ?? null}
        restoring={restoreArchived.isPending}
        error={match?.error ?? null}
        restoreBlocked={match?.restoreBlocked ?? false}
        onRestore={() => void restoreMatch()}
        onRegisterNew={() => void registerInstead()}
        onCancel={() => setMatch(null)}
      />
    </>
  );
}

function RegisteredCard({
  registered: { member, photoFailed },
  headingRef,
  onAnother,
}: {
  registered: Registered;
  headingRef: RefObject<HTMLHeadingElement>;
  onAnother: () => void;
}) {
  const { user } = useAuth();
  const { selectedBranchId } = useBranch();
  // The list shows the selected branch only; point to where the member actually is.
  const otherBranch = member.homeBranchId !== selectedBranchId;
  const ownerSeesAllBranches = user?.role === 'OWNER';
  const listUrl =
    otherBranch && ownerSeesAllBranches
      ? `${ROUTES.app.members}?branchId=${member.homeBranchId}`
      : ROUTES.app.members;

  return (
    <Card>
      <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success-subtle text-success">
          <CheckCircle2 aria-hidden="true" className="h-6 w-6" />
        </span>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold text-carbon-900 focus:outline-none"
        >
          {memberFullName(member)} is registered
        </h2>
        <p className="text-sm text-muted">
          Member number <span className="font-mono text-carbon-900">{member.memberNumber}</span>
          {' · '}
          {member.homeBranchName}
        </p>
        {member.portalAccess === 'INVITED' && member.email && (
          <p className="text-sm text-muted">A portal invitation was emailed to {member.email}.</p>
        )}
        {otherBranch && !ownerSeesAllBranches && (
          <p className="max-w-md text-sm text-muted">
            They are listed under {member.homeBranchName}. Switch to that branch to see them in the
            members list.
          </p>
        )}
        {photoFailed && (
          <p role="alert" className="max-w-md text-sm font-medium text-warning">
            The photo could not be uploaded. The member is saved; add the photo again from their
            profile.
          </p>
        )}
      </CardBody>
      <CardFooter className="justify-center">
        <Link to={listUrl} className={buttonVariants({ variant: 'secondary' })}>
          Back to members
        </Link>
        <Button type="button" variant="secondary" onClick={onAnother}>
          Register another member
        </Button>
        <Link to={memberProfilePath(member.id)} className={buttonVariants()}>
          Open profile
        </Link>
      </CardFooter>
    </Card>
  );
}
