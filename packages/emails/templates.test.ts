import { describe, expect, test } from "bun:test";
import { render } from "@react-email/components";

import OrderStatusEmail from "./emails/order-status";
import OtpSignInEmail from "./emails/otp-sign-in";
import ResetPasswordEmail from "./emails/reset-password";
import WelcomeEmail from "./emails/welcome";

const templates = {
  welcome: WelcomeEmail({ username: "Инженер" }),
  "otp-sign-in": OtpSignInEmail({ otp: "482916", expiresInMinutes: 10 }),
  "reset-password": ResetPasswordEmail({}),
  "order-status": OrderStatusEmail({
    customerName: "Максим",
    orderNumber: 1042,
    statusLabel: "Печатается в термокамере",
  }),
};

describe("email templates", () => {
  for (const [name, element] of Object.entries(templates)) {
    test(`renders ${name} in the ParamLab theme`, async () => {
      const html = await render(element);

      expect(html).toContain("Parametric CAD engine");
      expect(html).toContain("CAD · 0.1 mm");
      expect(html).toContain("rgb(255,136,85)");
      expect(html).toContain("rgb(25,27,30)");
      expect(html).not.toContain('href="undefined');
    });
  }
});
