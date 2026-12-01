use flowery_license_issuer::{issue_for_days, read_key};
use flowery_license_protocol::issuer::generate_key;
use std::{
    env,
    error::Error,
    fs::{self, OpenOptions},
    io::{self, Write},
    path::{Path, PathBuf},
    process::ExitCode,
};
use zeroize::Zeroizing;

const USAGE: &str = "Usage:\n  flowery-license-issuer keygen <private-key-file> <public-key-file>\n  flowery-license-issuer public-key <private-key-file> <public-key-file>\n  flowery-license-issuer issue <private-key-file> <device-id> <valid-days>";

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = env::args().skip(1).collect();
    match args.as_slice() {
        [command] if command == "--help" || command == "-h" => println!("{USAGE}"),
        [command, private_path, public_path] if command == "keygen" => {
            generate_key_files(Path::new(private_path), Path::new(public_path))?;
        }
        [command, private_path, public_path] if command == "public-key" => {
            let key = read_key(Path::new(private_path))?;
            write_new_file(Path::new(public_path), key.verifying_key().as_bytes())?;
        }
        [command, private_path, device_id, days] if command == "issue" => {
            print_license(Path::new(private_path), device_id, days)?;
        }
        _ => return Err(USAGE.into()),
    }
    Ok(())
}

fn generate_key_files(private_path: &Path, public_path: &Path) -> Result<(), Box<dyn Error>> {
    let private_path = private_key_destination(private_path)?;
    let key = generate_key()?;
    let seed = Zeroizing::new(key.to_bytes());
    write_new_file(&private_path, seed.as_ref())?;
    write_new_file(public_path, key.verifying_key().as_bytes()).map_err(|error| {
        format!("Private key saved. Public key export failed: {error}. Retry using public-key.")
    })?;
    Ok(())
}

fn private_key_destination(path: &Path) -> Result<PathBuf, Box<dyn Error>> {
    let directory = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty());
    let directory = fs::canonicalize(directory.unwrap_or(Path::new(".")))?;
    let filename = path
        .file_name()
        .ok_or("Private key path must include a filename")?;
    if directory
        .ancestors()
        .any(|parent| parent.join(".git").exists())
    {
        return Err("Choose a restricted private key directory outside Git repositories".into());
    }
    Ok(directory.join(filename))
}

fn write_new_file(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(path)?;
    if let Err(error) = file.write_all(bytes).and_then(|_| file.sync_all()) {
        drop(file);
        fs::remove_file(path)?;
        return Err(error);
    }
    Ok(())
}

fn print_license(private_path: &Path, device_id: &str, days: &str) -> Result<(), Box<dyn Error>> {
    let key = read_key(private_path)?;
    let token = issue_for_days(&key, device_id, days.parse()?)?;
    writeln!(io::stdout().lock(), "{token}")?;
    Ok(())
}
