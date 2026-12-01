use flowery_license_protocol::issuer::{IssuerKey, issue_license};
use std::{
    error::Error,
    fs::File,
    io::Read,
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};
use zeroize::Zeroizing;

const SECONDS_PER_DAY: u64 = 86_400;

pub fn read_key(path: &Path) -> Result<IssuerKey, Box<dyn Error>> {
    let mut bytes = Zeroizing::new([0u8; 32]);
    let mut file = File::open(path)?;
    file.read_exact(bytes.as_mut())?;
    if file.read(&mut [0u8; 1])? != 0 {
        return Err("Private key file must contain exactly 32 bytes".into());
    }
    Ok(IssuerKey::from_bytes(&bytes))
}

pub fn issue_for_days(
    key: &IssuerKey,
    device_id: &str,
    days: u64,
) -> Result<String, Box<dyn Error>> {
    let lifetime = days
        .checked_mul(SECONDS_PER_DAY)
        .ok_or("Invalid license duration")?;
    let issued_at = SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs();
    let expires_at = issued_at
        .checked_add(lifetime)
        .ok_or("License expiry overflows")?;
    Ok(issue_license(key, device_id, issued_at, expires_at)?)
}
