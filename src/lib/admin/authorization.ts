export type AuthenticatedAdminUser = Readonly<{ id: string }>;

export type AdminAuthorizationDependencies = Readonly<{
  getAuthenticatedUser: () => Promise<AuthenticatedAdminUser | null>;
  isConfiguredOwner: (userId: string) => Promise<boolean>;
}>;

export type AdminAuthorizationErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_AUTHORIZED"
  | "AUTHORIZATION_UNAVAILABLE";

export class AdminAuthorizationError extends Error {
  readonly code: AdminAuthorizationErrorCode;

  constructor(
    code: AdminAuthorizationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AdminAuthorizationError";
    this.code = code;
  }
}

export async function authorizeDeliveryZoneAdmin(
  dependencies: AdminAuthorizationDependencies,
): Promise<AuthenticatedAdminUser> {
  let user: AuthenticatedAdminUser | null;
  try {
    user = await dependencies.getAuthenticatedUser();
  } catch {
    throw new AdminAuthorizationError(
      "AUTHORIZATION_UNAVAILABLE",
      "Administrator authentication is unavailable.",
    );
  }
  if (!user) {
    throw new AdminAuthorizationError(
      "UNAUTHENTICATED",
      "Sign in is required.",
    );
  }
  try {
    if (!(await dependencies.isConfiguredOwner(user.id))) {
      throw new AdminAuthorizationError(
        "NOT_AUTHORIZED",
        "This account is not configured as a delivery-zone owner.",
      );
    }
  } catch (error) {
    if (error instanceof AdminAuthorizationError) throw error;
    throw new AdminAuthorizationError(
      "AUTHORIZATION_UNAVAILABLE",
      "Administrator authorization is unavailable.",
    );
  }
  return user;
}
