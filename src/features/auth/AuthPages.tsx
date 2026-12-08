import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Eye, EyeOff, Flower2, UserRound } from "lucide-react";
import { ScrollArea } from "../../shared/ScrollArea";
import { authApi, authError } from "./api";
import type { Session } from "./api";

export function SignIn({ onLogin }: { onLogin: (session: Session) => void }) {
  const [setup, setSetup] = useState<boolean | null>(null);
  const [usernames, setUsernames] = useState<string[]>([]);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    authApi.needsSetup().then(
      async (required) => {
        if (!active) return;
        const accounts = required ? [] : await authApi.listUsernames().catch(() => []);
        if (active) {
          setUsernames(accounts);
          setSetup(required);
        }
      },
      (failure: unknown) => { if (active) setLoadError(authError(failure)); },
    );
    return () => { active = false; };
  }, [reload]);

  return (
    <main className="workspace narrow auth-workspace">
      {setup === null ? (
        <div className="section-card auth-card">
          {loadError ? <>
            <p role="alert">{loadError}</p>
            <button className="button secondary" onClick={() => {
              setLoadError("");
              setReload((value) => value + 1);
            }}>إعادة المحاولة</button>
          </> : <p role="status">جاري تحميل إعدادات الدخول…</p>}
        </div>
      ) : <CredentialsForm
        title={setup ? "إعداد حساب صاحب المحل" : "تسجيل الدخول"}
        action={setup ? "إنشاء الحساب" : "دخول"}
        creating={setup}
        shopNameField={setup}
        usernames={usernames}
        onSubmit={async (credentials) => {
          if (setup) {
            await authApi.setup(credentials);
            setSetup(false);
          }
          onLogin(await authApi.login({ username: credentials.username, password: credentials.password }));
        }}
      />}
    </main>
  );
}

export function CashierAccountSection({ token }: { token: string }) {
  const [success, setSuccess] = useState("");
  return (
    <section>
      {success && <p className="message success" role="status">{success}</p>}
      <CredentialsForm
        title="إضافة حساب كاشير"
        embedded
        action="إنشاء الحساب"
        creating
        onSubmit={async (credentials) => {
          setSuccess("");
          await authApi.createCashier(token, credentials);
          setSuccess("تم إنشاء حساب الكاشير.");
        }}
      />
    </section>
  );
}

function CredentialsForm({ title, action, creating, onSubmit, embedded, shopNameField = false, usernames }: {
  title: string;
  action: string;
  creating: boolean;
  embedded?: boolean;
  shopNameField?: boolean;
  usernames?: string[];
  onSubmit: (credentials: { username: string; password: string; shopName?: string }) => Promise<void>;
}) {
  const busy = useRef(false);
  const [selectedUsername, setSelectedUsername] = useState<string | null>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const showAccounts = !creating && !!usernames?.length;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    busy.current = true;
    setPending(true);
    setError("");
    try {
      await onSubmit({ username: selectedUsername ?? String(data.get("username")), password: String(data.get("password")), ...(shopNameField ? { shopName: String(data.get("shopName") ?? "").trim() } : {}) });
      form.reset();
      setPassword("");
    } catch (failure) {
      setPassword("");
      setPasswordVisible(false);
      setError(authError(failure));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <section className={embedded ? undefined : "section-card auth-card"}>
      {!embedded && <div className="auth-brand">
        <span className="auth-brand-mark" aria-hidden="true"><Flower2 size={29} strokeWidth={1.7} /></span>
        <div><strong lang="en" dir="ltr">Flowery</strong><p>كل تفاصيل المحل في مكان واحد</p></div>
      </div>}
      {embedded ? <h2 id="credentials-title">{title}</h2> : <h1 id="credentials-title">{title}</h1>}
      {showAccounts && (
        <>
          <p id="account-picker-label" className="auth-account-prompt">اختر حسابك</p>
          <ScrollArea as="ul" className="auth-accounts" aria-labelledby="account-picker-label" tabIndex={-1}>
            {usernames?.map((username) => (
              <li key={username}>
                <button
                  className="auth-account-row"
                  type="button"
                  aria-pressed={selectedUsername === username}
                  disabled={pending}
                  onClick={() => {
                    setSelectedUsername(username);
                    setPassword("");
                    setPasswordVisible(false);
                    setError("");
                    if (selectedUsername === username) passwordField.current?.focus();
                  }}
                >
                  <UserRound size={20} aria-hidden="true" />
                  <bdi>{username}</bdi>
                </button>
              </li>
            ))}
          </ScrollArea>
        </>
      )}
      {(!showAccounts || selectedUsername !== null) && (
        <form className="stack-form" aria-labelledby="credentials-title" onSubmit={submit}>
          {shopNameField && <label>اسم المحل<input name="shopName" type="text" autoComplete="organization" maxLength={80} placeholder="مثال: محل الورد" /></label>}
          {selectedUsername === null ? (
            <label>اسم المستخدم *
              <input name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64} />
            </label>
          ) : <input type="hidden" name="username" autoComplete="username" value={selectedUsername} />}
          <div className={showAccounts ? "auth-password" : undefined}>
            <label>كلمة السر *
              <input
                key={selectedUsername}
                ref={passwordField}
                name="password"
                type={passwordVisible ? "text" : "password"}
                autoFocus={showAccounts}
                autoComplete={creating ? "new-password" : "current-password"}
                value={showAccounts ? password : undefined}
                onChange={showAccounts ? (event) => setPassword(event.currentTarget.value) : undefined}
                readOnly={showAccounts && pending}
                required
                minLength={creating ? 8 : undefined}
                maxLength={1024}
              />
            </label>
            {showAccounts && (
              <button
                className="auth-password-toggle"
                type="button"
                disabled={pending}
                aria-label={passwordVisible ? "إخفاء كلمة السر" : "إظهار كلمة السر"}
                onClick={() => setPasswordVisible((visible) => !visible)}
              >
                {passwordVisible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
              </button>
            )}
          </div>
          {error && <p className="message error" role="alert">{error}</p>}
          <button className="button primary" type="submit" disabled={pending || (showAccounts && password === "")}>{pending ? "جاري الحفظ…" : action}</button>
        </form>
      )}
    </section>
  );
}
