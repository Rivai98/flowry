use super::auth::{AuthError, Operator, Role, Sessions};
use super::licensing::ensure_active;
use tauri::AppHandle;

/// Shared command-boundary error variants produced by license, session, and role guards.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum GuardError {
    LicenseRequired,
    Unauthorized,
    OwnerRequired,
    Storage,
}

/// Ensures the application has an active, valid, non-expired offline license.
pub(crate) fn require_license(app: &AppHandle) -> Result<(), GuardError> {
    require_license_with(|| ensure_active(app))
}

pub(crate) fn require_license_with<T, E>(
    check: impl FnOnce() -> Result<T, E>,
) -> Result<(), GuardError> {
    check().map(|_| ()).map_err(|_| GuardError::LicenseRequired)
}

/// Verifies that the caller holds a valid active session token and returns its operator.
pub(crate) fn require_session(sessions: &Sessions, token: &str) -> Result<Operator, GuardError> {
    sessions.operator(token).map_err(|error| match error {
        AuthError::Storage => GuardError::Storage,
        _ => GuardError::Unauthorized,
    })
}

/// Verifies that the caller holds a valid active session belonging to an owner.
pub(crate) fn require_owner(sessions: &Sessions, token: &str) -> Result<Operator, GuardError> {
    let operator = require_session(sessions, token)?;
    if matches!(operator.role, Role::Owner) {
        Ok(operator)
    } else {
        Err(GuardError::OwnerRequired)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::licensing::ActivationIssue;
    use flowery_license_protocol::{LicenseError, verify_license};

    #[test]
    fn require_license_with_maps_missing_and_expired_to_license_required() {
        let missing = require_license_with(|| Err::<(), _>(ActivationIssue::Missing));
        assert_eq!(missing, Err(GuardError::LicenseRequired));

        let expired = require_license_with(|| Err::<(), _>(LicenseError::Expired));
        assert_eq!(expired, Err(GuardError::LicenseRequired));

        let malformed =
            require_license_with(|| verify_license("invalid-token", &[0_u8; 32], "dev-1", 100));
        assert_eq!(malformed, Err(GuardError::LicenseRequired));

        let active = require_license_with(|| Ok::<(), ActivationIssue>(()));
        assert_eq!(active, Ok(()));
    }

    #[test]
    fn require_session_and_require_owner_enforce_session_and_role() {
        let owner = Operator {
            id: 1,
            role: Role::Owner,
        };
        let cashier = Operator {
            id: 2,
            role: Role::Cashier,
        };

        let empty_sessions = Sessions::default();
        assert_eq!(
            require_session(&empty_sessions, "any-token").err(),
            Some(GuardError::Unauthorized)
        );
        assert_eq!(
            require_owner(&empty_sessions, "any-token").err(),
            Some(GuardError::Unauthorized)
        );

        let cashier_sessions = Sessions::for_test("cashier-token", cashier);
        assert_eq!(
            require_session(&cashier_sessions, "wrong-token").err(),
            Some(GuardError::Unauthorized)
        );
        assert_eq!(
            require_session(&cashier_sessions, "cashier-token").map(|op| op.id),
            Ok(2)
        );
        assert_eq!(
            require_owner(&cashier_sessions, "cashier-token").err(),
            Some(GuardError::OwnerRequired)
        );

        let owner_sessions = Sessions::for_test("owner-token", owner);
        assert_eq!(
            require_owner(&owner_sessions, "owner-token").map(|op| op.id),
            Ok(1)
        );
    }
}
