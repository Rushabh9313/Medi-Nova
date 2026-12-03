const methods: Record<string, string> = {
  Cash: "#087E74",
  Card: "#385FC1",
  UPI: "#9247AB",
  Insurance: "#AB610E",
  Unspecified: "#677485",
};

export function paymentColor(method: string) {
  return methods[method] ?? "#677485";
}
