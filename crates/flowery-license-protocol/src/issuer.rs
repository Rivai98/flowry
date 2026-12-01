pub use ed25519_dalek::SigningKey as IssuerKey;
use ed25519_dalek::{Signer, SigningKey};
use rand_core::{OsRng, RngCore};
use zeroize::Zeroizing;

use crate::{
    Engine, LicenseClaims, LicenseError, PRODUCT, TOKEN_PREFIX, URL_SAFE_NO_PAD, VERSION,
    signed_message, validate_claims,
};

pub fn generate_key() -> Result<IssuerKey, rand_core::Error> {
    let mut seed = Zeroizing::new([0; 32]);
    OsRng.try_fill_bytes(seed.as_mut())?;
    Ok(SigningKey::from_bytes(&seed))
}

pub fn issue_license(
    key: &IssuerKey,
    device_id: &str,
    issued_at: u64,
    expires_at: u64,
) -> Result<String, IssueError> {
    let mut random_id = [0; 16];
    OsRng.try_fill_bytes(&mut random_id)?;
    let claims = LicenseClaims {
        version: VERSION,
        product: PRODUCT.to_owned(),
        license_id: format!("{:032x}", u128::from_be_bytes(random_id)),
        device_id: device_id.to_owned(),
        issued_at,
        expires_at,
    };
    validate_claims(&claims)?;
    let payload = serde_json::to_vec(&claims)?;
    let signature = key.sign(&signed_message(&payload));
    Ok(format!(
        "{TOKEN_PREFIX}.{}.{}",
        URL_SAFE_NO_PAD.encode(payload),
        URL_SAFE_NO_PAD.encode(signature.to_bytes())
    ))
}

#[derive(Debug, thiserror::Error)]
pub enum IssueError {
    #[error(transparent)]
    Claims(#[from] LicenseError),
    #[error("OS randomness unavailable: {0}")]
    Random(#[from] rand_core::Error),
    #[error(transparent)]
    Encoding(#[from] serde_json::Error),
}
