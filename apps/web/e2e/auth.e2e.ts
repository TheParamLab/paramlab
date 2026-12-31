import { expect, test } from "@playwright/test";

function uniqueEmail() {
  return `e2e-${crypto.randomUUID()}@example.com`;
}

type InbucketMessageSummary = { id: string };
type InbucketMessage = { body?: { text?: string } };

async function readOtpFromMailbox(email: string): Promise<string> {
  const mailbox = email.split("@")[0];
  let otp = "";

  await expect
    .poll(
      async () => {
        const listResponse = await fetch(
          `http://localhost:9000/api/v1/mailbox/${mailbox}`,
        );
        if (!listResponse.ok) return "";
        const messages =
          (await listResponse.json()) as InbucketMessageSummary[];
        const latest = messages[0];
        if (!latest) return "";

        const messageResponse = await fetch(
          `http://localhost:9000/api/v1/mailbox/${mailbox}/${latest.id}`,
        );
        if (!messageResponse.ok) return "";
        const message = (await messageResponse.json()) as InbucketMessage;
        otp = message.body?.text?.match(/\b\d{6}\b/)?.[0] ?? "";
        return otp;
      },
      { timeout: 10_000 },
    )
    .toMatch(/^\d{6}$/);

  return otp;
}

test("signs in with the emailed OTP and returns to the callback destination", async ({
  page,
}) => {
  const email = uniqueEmail();

  await page.goto(
    "/auth/login?callbackUrl=%2Fcabinet%2Forders%3Fstatus%3Dactive&draft=1&partType=bushing&material=petgcf&d1=42&d2=34&h=30&qty=2&price=1450",
  );

  await expect(page.getByText("Конфигурация сохранена")).toBeVisible();
  await expect(page.getByTestId("draft-part-dimensions")).toHaveText(
    "D42 × T4 × H30",
  );
  await expect(page.getByTestId("draft-part-material")).toHaveText("PETG-CF");

  await page.getByLabel("Рабочая или личная почта").fill(email);
  await page.getByRole("button", { name: "Получить код" }).click();

  await expect(page.getByText("Введите код из письма")).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByLabel("Цифра 1 из 6")).toBeVisible();

  const otp = await readOtpFromMailbox(email);
  await page.getByLabel("Цифра 1 из 6").fill(otp);

  await expect(page).toHaveURL(/\/cabinet\/orders/, { timeout: 10_000 });
  const url = new URL(page.url());
  expect(url.searchParams.get("status")).toBe("active");
  await expect(page.getByRole("button", { name: email })).toBeVisible();
  expect(
    await page.evaluate(() => window.localStorage.getItem("otp_email")),
  ).toBeNull();

  await page.goto("/auth/login?callbackUrl=%2Fcabinet%2Fparts");
  await expect(page).toHaveURL(/\/cabinet\/parts$/, { timeout: 10_000 });
});

test("shows error on invalid 6-digit OTP code and clears error on next input", async ({
  page,
}) => {
  const email = uniqueEmail();

  await page.route("**/api/auth/email-otp/send-verification-otp", (route) =>
    route.fulfill({ json: { success: true } }),
  );
  await page.route("**/api/auth/sign-in/email-otp", (route) =>
    route.fulfill({ status: 400, json: { code: "INVALID_OTP" } }),
  );
  await page.goto("/auth/login");
  await page.getByLabel("Рабочая или личная почта").fill(email);
  await page.getByRole("button", { name: "Получить код" }).click();

  await expect(page.getByText("Введите код из письма")).toBeVisible();

  const firstSlot = page.getByLabel("Цифра 1 из 6");
  await firstSlot.fill("000000");

  await expect(page.getByTestId("otp-error-message")).toHaveText(
    "Код не совпал или истёк. Проверьте письмо",
  );

  // При начале повторного ввода ошибка сразу сбрасывается
  await page.getByLabel("Цифра 6 из 6").press("Backspace");
  await expect(page.getByTestId("otp-error-message")).toBeHidden();
});

test("explains OTP rate limiting instead of blaming the code", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("otp_email", "limited@example.com");
  });
  await page.route("**/api/auth/sign-in/email-otp", (route) =>
    route.fulfill({
      status: 429,
      json: { message: "Too many requests. Please try again later." },
    }),
  );
  await page.goto("/auth/otp");

  await page.getByLabel("Цифра 1 из 6").fill("123456");

  await expect(page.getByTestId("otp-error-message")).toHaveText(
    "Слишком много попыток. Подождите около минуты и попробуйте снова",
  );
});

test("keeps six OTP slots visible and preserves positions when a middle digit is removed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.addInitScript(() => {
    localStorage.setItem("otp_email", "mobile@example.com");
  });
  await page.route("**/api/auth/sign-in/email-otp", (route) =>
    route.fulfill({ status: 400, json: { message: "Invalid code" } }),
  );
  await page.goto("/auth/otp");

  const group = page.getByRole("group", {
    name: "6-значный код подтверждения",
  });
  const slots = group.getByRole("textbox");
  await expect(slots).toHaveCount(6);
  for (const slot of await slots.all()) {
    await expect(slot).toBeVisible();
    const bounds = await slot.boundingBox();
    const groupBounds = await group.boundingBox();
    if (!bounds || !groupBounds) throw new Error("OTP inputs have no bounds");
    expect(bounds.x).toBeGreaterThanOrEqual(groupBounds.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(
      groupBounds.x + groupBounds.width,
    );
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    expect(bounds.width).toBeLessThanOrEqual(48);
  }

  await slots.first().fill("123456");
  await expect(page.getByTestId("otp-error-message")).toBeVisible();
  await slots.nth(2).press("Delete");
  await expect(slots.nth(2)).toHaveValue("");
  await expect(slots.nth(3)).toHaveValue("4");
  await expect(slots.nth(5)).toHaveValue("6");
  await expect(
    page.getByRole("button", { name: "Подтвердить и войти" }),
  ).toBeDisabled();

  const verification = page.waitForRequest("**/api/auth/sign-in/email-otp");
  await slots.nth(2).fill("7");
  expect((await verification).postDataJSON()).toMatchObject({ otp: "127456" });
});

test("opens OTP entry when browser storage rejects email reads and writes", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const { getItem, setItem } = Storage.prototype;
    Storage.prototype.getItem = function (key) {
      if (key === "otp_email") throw new DOMException("Storage unavailable");
      return getItem.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key === "otp_email") throw new DOMException("Storage unavailable");
      setItem.call(this, key, value);
    };
  });
  await page.route("**/api/auth/email-otp/send-verification-otp", (route) =>
    route.fulfill({ json: { success: true } }),
  );
  await page.goto("/auth/otp");
  const email = page.getByLabel("Рабочая или личная почта");
  await email.fill("storage@example.com");
  await page.getByRole("button", { name: "Получить код" }).click();
  await expect(page.getByText("Введите код из письма")).toBeVisible();
  await expect(page.getByText("storage@example.com")).toBeVisible();
});
