import { invoke } from "@tauri-apps/api/core";

export type Session = { token: string; role: "owner" | "cashier"; username: string };
type Credentials = { username: string; password: string; shopName?: string };

export const authApi = {
  needsSetup: () => invoke<boolean>("auth_needs_setup"),
  listUsernames: () => invoke<string[]>("auth_list_usernames"),
  setup: (credentials: Credentials) => invoke<void>("auth_setup", { ...credentials, shopName: credentials.shopName ?? null }),
  login: (credentials: Credentials) => invoke<Session>("auth_login", credentials),
  logout: (token: string) => invoke<void>("auth_logout", { token }),
  createCashier: (token: string, credentials: Credentials) =>
    invoke<void>("auth_create_cashier", { token, ...credentials }),
  getShopName: (token: string) => invoke<string>("store_get_name", { token }),
  setShopName: (token: string, shopName: string) => invoke<string>("store_set_name", { token, shopName }),
};

export function authError(error: unknown) {
  switch (error) {
    case "invalid_input": return "راجع اسم المستخدم. كلمة السر لازم تكون ٨ حروف أو أكتر.";
    case "invalid_shop_name": return "اسم المحل لازم يكون ٨٠ حرف أو أقل.";
    case "invalid_credentials": return "اسم المستخدم أو كلمة السر غير صحيحة.";
    case "already_configured": return "حساب صاحب المحل موجود بالفعل.";
    case "username_taken": return "اسم المستخدم ده مستخدم بالفعل.";
    case "unauthorized":
    case "owner_required": return "العملية دي محتاجة صلاحية صاحب المحل.";
    case "license_required": return "تفعيل Flowery مطلوب.";
    default: return "حصلت مشكلة. حاول مرة تانية.";
  }
}
