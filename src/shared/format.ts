const currency = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });
const number = new Intl.NumberFormat("ar-EG");

export const moneyPattern = "[0-9]{1,7}(\\.[0-9]{1,2})?";

export function formatMoney(minor: number) {
  return currency.format(minor / 100);
}

export function formatQuantity(quantity: number) {
  return number.format(quantity);
}

export function moneyInMinorUnits(value: string) {
  const [whole = "0", fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
