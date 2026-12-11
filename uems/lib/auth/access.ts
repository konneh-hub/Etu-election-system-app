export type AccessScope = {
  electionId?: string;
  facultyId?: string;
  departmentId?: string;
};

export type UserPermission = {
  key: string;
  electionId: string | null;
  facultyId: string | null;
  departmentId: string | null;
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  username: string | null;
  status: string;
  displayName: string;
  roles: string[];
  permissions: UserPermission[];
};

export function hasPermission(
  user: AuthenticatedUser,
  permissionKey: string,
  scope: AccessScope = {},
) {
  return user.permissions.some((grant) => {
    if (grant.key !== permissionKey) {
      return false;
    }

    return (
      (!grant.electionId || grant.electionId === scope.electionId) &&
      (!grant.facultyId || grant.facultyId === scope.facultyId) &&
      (!grant.departmentId || grant.departmentId === scope.departmentId)
    );
  });
}
