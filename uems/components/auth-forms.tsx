"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  changePasswordAction,
  assignRoleAction,
  loginAction,
  logoutAction,
  registerAction,
  reviewAccountAction,
  requestPasswordResetAction,
  resendVerificationAction,
  resetPasswordAction,
  revokeRoleAction,
  verifyEmailAction,
  type AuthActionState,
} from "@/app/actions/auth";

function SubmitButton({ children, pendingText = "Please wait..." }: { children: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="button button-primary form-submit" type="submit" disabled={pending}>
      {pending ? pendingText : children}
      {!pending && <span aria-hidden="true">→</span>}
    </button>
  );
}

function ActionNotice({ state }: { state: AuthActionState }) {
  if (!state) return null;
  return (
    <p className={`form-notice${state.success ? " notice-success" : " notice-error"}`} role="status">
      {state.message}
    </p>
  );
}

export function LoginForm({ nextPath }: { nextPath: string }) {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="auth-form">
      <input type="hidden" name="next" value={nextPath} />
      <label htmlFor="identifier">Student ID, email, or username</label>
      <input id="identifier" name="identifier" type="text" autoComplete="username" required maxLength={320} />
      <div className="label-row">
        <label htmlFor="login-password">Password</label>
        <Link href="/forgot-password">Forgot password?</Link>
      </div>
      <input id="login-password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
      <ActionNotice state={state} />
      <SubmitButton>Sign in securely</SubmitButton>
      <p className="form-switch">New to ETU Elections? <Link href="/register">Create an account</Link></p>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, undefined);
  return (
    <form action={action} className="auth-form">
      <label htmlFor="category">Account type</label>
      <select id="category" name="category" defaultValue="STUDENT" required>
        <option value="STUDENT">Student</option>
        <option value="STAFF">Lecturer / staff</option>
      </select>
      <label htmlFor="institutional-id">Institutional ID</label>
      <input id="institutional-id" name="institutionalId" autoComplete="off" required maxLength={64} />
      <label htmlFor="register-email">Institutional email</label>
      <input id="register-email" name="email" type="email" autoComplete="email" required maxLength={320} />
      <label htmlFor="register-password">Create password</label>
      <input id="register-password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
      <p className="field-hint">Use at least 8 characters with uppercase and lowercase letters, a number, and a symbol.</p>
      <label htmlFor="confirm-password">Confirm password</label>
      <input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
      <p className="field-hint">Registration is available only for active records in the university-approved roster.</p>
      <ActionNotice state={state} />
      <SubmitButton pendingText="Creating account...">Create account</SubmitButton>
      <p className="form-switch">Already registered? <Link href="/login">Sign in</Link></p>
      <p className="form-switch">Need a new verification link? <Link href="/verify-email">Resend verification</Link></p>
    </form>
  );
}

export function VerifyEmailForm({ token }: { token: string }) {
  const [state, action] = useActionState(verifyEmailAction, undefined);
  return (
    <form action={action} className="auth-form">
      <input type="hidden" name="token" value={token} />
      <p className="form-copy">Confirm the email address associated with your ETU account. This link can be used once.</p>
      <ActionNotice state={state} />
      <SubmitButton pendingText="Verifying...">Verify email address</SubmitButton>
      {state?.success && <Link className="form-secondary-link" href="/login">Continue to sign in</Link>}
    </form>
  );
}

export function ResendVerificationForm() {
  const [state, action] = useActionState(resendVerificationAction, undefined);
  return (
    <form action={action} className="auth-form compact-form">
      <label htmlFor="resend-email">Institutional email</label>
      <input id="resend-email" name="email" type="email" autoComplete="email" required maxLength={320} />
      <ActionNotice state={state} />
      <SubmitButton pendingText="Sending...">Resend verification link</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordResetAction, undefined);
  return (
    <form action={action} className="auth-form">
      <label htmlFor="recovery-email">Email address</label>
      <input id="recovery-email" name="email" type="email" autoComplete="email" required maxLength={320} />
      <p className="field-hint">If an active account matches, we will send a one-time reset link.</p>
      <ActionNotice state={state} />
      <SubmitButton pendingText="Requesting link...">Send reset link</SubmitButton>
      <p className="form-switch"><Link href="/login">Return to sign in</Link></p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="auth-form">
      <input type="hidden" name="token" value={token} />
      <label htmlFor="reset-password">New password</label>
      <input id="reset-password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
      <p className="field-hint">At least 8 characters, including uppercase and lowercase letters, a number, and a symbol.</p>
      <label htmlFor="reset-confirm-password">Confirm new password</label>
      <input id="reset-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
      <ActionNotice state={state} />
      <SubmitButton pendingText="Updating password...">Set new password</SubmitButton>
      {state?.success && <Link className="form-secondary-link" href="/login">Continue to sign in</Link>}
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="auth-form">
      <label htmlFor="current-password">Current password</label>
      <input id="current-password" name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} />
      <label htmlFor="new-password">New password</label>
      <input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
      <p className="field-hint">At least 8 characters, including uppercase and lowercase letters, a number, and a symbol.</p>
      <label htmlFor="new-password-confirm">Confirm new password</label>
      <input id="new-password-confirm" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
      <ActionNotice state={state} />
      <SubmitButton pendingText="Changing password...">Change password</SubmitButton>
    </form>
  );
}

export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <button className="button button-outline" type="submit">Sign out</button>
    </form>
  );
}

export function RoleAssignmentForm({
  roles,
  elections,
  faculties,
  departments,
}: {
  roles: { key: string; name: string }[];
  elections: { id: string; name: string }[];
  faculties: { id: string; name: string }[];
  departments: { id: string; facultyId: string; name: string }[];
}) {
  const [state, action] = useActionState(assignRoleAction, undefined);
  return (
    <form action={action} className="auth-form access-form">
      <label htmlFor="target-email">Active account email</label>
      <input id="target-email" name="email" type="email" autoComplete="off" required maxLength={320} />
      <label htmlFor="role-key">Role</label>
      <select id="role-key" name="roleKey" required defaultValue="">
        <option value="" disabled>Select a role</option>
        {roles.map((role) => <option value={role.key} key={role.key}>{role.name}</option>)}
      </select>
      <p className="field-hint">Leave scope fields blank for a global role. A department scope requires its faculty ID.</p>
      <label htmlFor="scope-election">Election <span>(optional)</span></label>
      <select id="scope-election" name="electionId" defaultValue="">
        <option value="">All elections / no election scope</option>
        {elections.map((election) => <option value={election.id} key={election.id}>{election.name}</option>)}
      </select>
      <label htmlFor="scope-faculty">Faculty <span>(optional)</span></label>
      <select id="scope-faculty" name="facultyId" defaultValue="">
        <option value="">All faculties / no faculty scope</option>
        {faculties.map((faculty) => <option value={faculty.id} key={faculty.id}>{faculty.name}</option>)}
      </select>
      <label htmlFor="scope-department">Department <span>(optional)</span></label>
      <select id="scope-department" name="departmentId" defaultValue="">
        <option value="">All departments / no department scope</option>
        {departments.map((department) => {
          const faculty = faculties.find((entry) => entry.id === department.facultyId);
          return <option value={department.id} key={department.id}>{faculty ? `${faculty.name} · ` : ""}{department.name}</option>;
        })}
      </select>
      <ActionNotice state={state} />
      <SubmitButton pendingText="Assigning role...">Assign role</SubmitButton>
    </form>
  );
}

export function RevokeRoleForm({ assignmentId }: { assignmentId: string }) {
  const [state, action] = useActionState(revokeRoleAction, undefined);
  return (
    <form action={action} className="revoke-form">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <ActionNotice state={state} />
      <SubmitButton pendingText="Revoking...">Revoke</SubmitButton>
    </form>
  );
}

export function ReviewAccountForm({ accountId }: { accountId: string }) {
  const [state, action] = useActionState(reviewAccountAction, undefined);
  return (
    <div className="account-review-actions">
      <form action={action}>
        <input type="hidden" name="accountId" value={accountId} />
        <input type="hidden" name="decision" value="APPROVE" />
        <ActionNotice state={state} />
        <SubmitButton pendingText="Reviewing...">Approve</SubmitButton>
      </form>
      <form action={action}>
        <input type="hidden" name="accountId" value={accountId} />
        <input type="hidden" name="decision" value="REJECT" />
        <button className="button button-outline" type="submit">Reject</button>
      </form>
    </div>
  );
}
