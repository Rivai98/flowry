use super::*;
use ed25519_dalek::{Signer, SigningKey};
use rand_core::{OsRng, RngCore};

const DEVICE: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_DEVICE: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdee";

fn key() -> SigningKey {
    let mut seed = [0; 32];
    OsRng.fill_bytes(&mut seed);
    SigningKey::from_bytes(&seed)
}

fn claims() -> LicenseClaims {
    LicenseClaims {
        version: 1,
        product: "flowery".into(),
        license_id: "0123456789abcdef0123456789abcdef".into(),
        device_id: DEVICE.into(),
        issued_at: 10,
        expires_at: 20,
    }
}

fn token(key: &SigningKey, claims: &LicenseClaims) -> String {
    let payload = serde_json::to_vec(claims).unwrap();
    let signature = key.sign(&signed_message(&payload));
    format!(
        "{TOKEN_PREFIX}.{}.{}",
        URL_SAFE_NO_PAD.encode(payload),
        URL_SAFE_NO_PAD.encode(signature.to_bytes())
    )
}

#[test]
fn accepts_only_during_the_signed_interval() {
    let key = key();
    let public_key = key.verifying_key().to_bytes();
    let claims = claims();
    let token = token(&key, &claims);

    assert_eq!(
        verify_license(&token, &public_key, DEVICE, 10),
        Ok(claims.clone())
    );
    assert_eq!(verify_license(&token, &public_key, DEVICE, 19), Ok(claims));
    assert_eq!(
        verify_license(&token, &public_key, DEVICE, 9),
        Err(LicenseError::NotYetValid)
    );
    assert_eq!(
        verify_license(&token, &public_key, DEVICE, 20),
        Err(LicenseError::Expired)
    );
}

#[test]
fn rejects_different_device_product_and_version() {
    let key = key();
    let public_key = key.verifying_key().to_bytes();
    let mut claims = claims();

    assert_eq!(
        verify_license(&token(&key, &claims), &public_key, OTHER_DEVICE, 10),
        Err(LicenseError::WrongDevice)
    );
    claims.product = "different-product".into();
    assert_eq!(
        verify_license(&token(&key, &claims), &public_key, DEVICE, 10),
        Err(LicenseError::WrongProduct)
    );
    claims.product = "flowery".into();
    claims.version = 2;
    assert_eq!(
        verify_license(&token(&key, &claims), &public_key, DEVICE, 10),
        Err(LicenseError::UnsupportedVersion)
    );
}

#[test]
fn rejects_modified_payload_and_wrong_signing_key() {
    let signing_key = key();
    let public_key = signing_key.verifying_key().to_bytes();
    let mut claims = claims();
    let token = token(&signing_key, &claims);
    let signature = token.rsplit_once('.').unwrap().1;
    claims.expires_at = 21;
    let changed_payload = URL_SAFE_NO_PAD.encode(serde_json::to_vec(&claims).unwrap());
    let tampered = format!("{TOKEN_PREFIX}.{changed_payload}.{signature}");

    assert_eq!(
        verify_license(&tampered, &public_key, DEVICE, 10),
        Err(LicenseError::InvalidSignature)
    );
    assert_eq!(
        verify_license(&token, &key().verifying_key().to_bytes(), DEVICE, 10),
        Err(LicenseError::InvalidSignature)
    );
}

#[cfg(feature = "issuer")]
#[test]
fn issuer_renews_only_by_signing_a_new_license() {
    let key = issuer::generate_key().unwrap();
    let public_key = key.verifying_key().to_bytes();
    let original = issuer::issue_license(&key, DEVICE, 10, 20).unwrap();
    let renewal = issuer::issue_license(&key, DEVICE, 20, 30).unwrap();

    let original_claims = verify_license(&original, &public_key, DEVICE, 19).unwrap();
    let renewal_claims = verify_license(&renewal, &public_key, DEVICE, 20).unwrap();
    assert_ne!(original_claims.license_id, renewal_claims.license_id);
    assert_eq!(
        verify_license(&original, &public_key, DEVICE, 20),
        Err(LicenseError::Expired)
    );
    assert!(issuer::issue_license(&key, DEVICE, 20, 20).is_err());
    assert!(issuer::issue_license(&key, "bad device id", 10, 20).is_err());
}
