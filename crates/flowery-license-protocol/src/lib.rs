use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};

#[cfg(feature = "issuer")]
pub mod issuer;

const TOKEN_PREFIX: &str = "FLOWERY1";
const SIGNATURE_DOMAIN: &[u8] = b"Flowery offline license v1\0";
const PRODUCT: &str = "flowery";
const VERSION: u8 = 1;
pub const MAX_TOKEN_LENGTH: usize = 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LicenseClaims {
    pub version: u8,
    pub product: String,
    pub license_id: String,
    pub device_id: String,
    pub issued_at: u64,
    pub expires_at: u64,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum LicenseError {
    #[error("malformed Flowery license token")]
    MalformedToken,
    #[error("invalid Flowery verification key")]
    InvalidPublicKey,
    #[error("invalid Flowery license signature")]
    InvalidSignature,
    #[error("unsupported Flowery license version")]
    UnsupportedVersion,
    #[error("license belongs to a different product")]
    WrongProduct,
    #[error("invalid Flowery license claims")]
    InvalidClaims,
    #[error("license belongs to a different device")]
    WrongDevice,
    #[error("license is not yet valid")]
    NotYetValid,
    #[error("license has expired")]
    Expired,
}

pub fn verify_license(
    token: &str,
    public_key: &[u8; 32],
    device_id: &str,
    now_unix: u64,
) -> Result<LicenseClaims, LicenseError> {
    let (payload, signature) = decode_token(token.trim())?;
    let key = VerifyingKey::from_bytes(public_key).map_err(|_| LicenseError::InvalidPublicKey)?;
    key.verify_strict(&signed_message(&payload), &signature)
        .map_err(|_| LicenseError::InvalidSignature)?;
    let claims: LicenseClaims =
        serde_json::from_slice(&payload).map_err(|_| LicenseError::MalformedToken)?;
    validate_claims(&claims)?;
    if claims.device_id != device_id {
        return Err(LicenseError::WrongDevice);
    }
    if now_unix < claims.issued_at {
        return Err(LicenseError::NotYetValid);
    }
    if now_unix >= claims.expires_at {
        return Err(LicenseError::Expired);
    }
    Ok(claims)
}

fn decode_token(token: &str) -> Result<(Vec<u8>, Signature), LicenseError> {
    if token.len() > MAX_TOKEN_LENGTH {
        return Err(LicenseError::MalformedToken);
    }
    let mut segments = token.split('.');
    match (
        segments.next(),
        segments.next(),
        segments.next(),
        segments.next(),
    ) {
        (Some(TOKEN_PREFIX), Some(payload), Some(signature), None) => {
            let payload = decode_segment(payload)?;
            let signature = Signature::from_slice(&decode_segment(signature)?)
                .map_err(|_| LicenseError::MalformedToken)?;
            Ok((payload, signature))
        }
        _ => Err(LicenseError::MalformedToken),
    }
}

fn decode_segment(segment: &str) -> Result<Vec<u8>, LicenseError> {
    URL_SAFE_NO_PAD
        .decode(segment)
        .map_err(|_| LicenseError::MalformedToken)
}

fn signed_message(payload: &[u8]) -> Vec<u8> {
    [SIGNATURE_DOMAIN, payload].concat()
}

fn validate_claims(claims: &LicenseClaims) -> Result<(), LicenseError> {
    if claims.version != VERSION {
        return Err(LicenseError::UnsupportedVersion);
    }
    if claims.product != PRODUCT {
        return Err(LicenseError::WrongProduct);
    }
    if !is_lower_hex(&claims.device_id, 64)
        || !is_lower_hex(&claims.license_id, 32)
        || claims.issued_at >= claims.expires_at
    {
        return Err(LicenseError::InvalidClaims);
    }
    Ok(())
}

fn is_lower_hex(text: &str, length: usize) -> bool {
    text.len() == length
        && text
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

#[cfg(test)]
mod tests;
