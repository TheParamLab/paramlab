import { mkdirSync, writeFileSync } from "node:fs";
import { render } from "@react-email/components";

import OrderStatusEmail from "./emails/order-status";
import OtpSignInEmail from "./emails/otp-sign-in";
import ResetPasswordEmail from "./emails/reset-password";
import WelcomeEmail from "./emails/welcome";

const previews = {
  welcome: WelcomeEmail({ username: "Инженер" }),
  "otp-sign-in": OtpSignInEmail({ otp: "482916", isSignUp: false }),
  "reset-password": ResetPasswordEmail({}),
  "order-status": OrderStatusEmail({
    customerName: "Максим",
    orderNumber: 1042,
    statusLabel: "Печатается в термокамере",
    note: "Корпусная деталь прошла контроль первого слоя без замечаний.",
    trackingUrl: "https://example.invalid/track/123",
  }),
};

mkdirSync("preview", { recursive: true });
for (const [name, element] of Object.entries(previews)) {
  writeFileSync(`preview/${name}.html`, await render(element));
}
