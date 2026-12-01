import { invoke } from "@tauri-apps/api/core";

export type Session = { token: string; role: "owner" | "cashier" };
type Credentials = { username: string; password: string };

export const authApi = {
  needsSetup: () => invoke<boolean>("auth_needs_setup"),
  setup: (credentials: Credentials) => invoke<void>("auth_setup", credentials),
  login: (credentials: Credentials) => invoke<Session>("auth_login", credentials),
  logout: (token: string) => invoke<void>("auth_logout", { token }),
  createCashier: (token: string, credentials: Credentials) =>
    invoke<void>("auth_create_cashier", { token, ...credentials }),
};

export function authError(error: unknown) {
  switch (error) {
    case "invalid_input": return "راجع اسم المستخدم. كلمة السر لازم تكون ٨ حروف أو أكتر.";
    case "invalid_credentials": return "اسم المستخدم أو كلمة السر غير صحيحة.";
    case "already_configured": return "حساب صاحب المحل موجود بالفعل.";
    case "username_taken": return "اسم المستخدم ده مستخدم بالفعل.";
    case "unauthorized":
    case "owner_required": return "العملية دي محتاجة صلاحية صاحب المحل.";
    case "license_required": return "تفعيل Flowery مطلوب.";
    default: return "حصلت مشكلة. حاول مرة تانية.";
  }
}
