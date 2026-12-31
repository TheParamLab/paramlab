import { expect, test } from "@playwright/test";

test("landing page is public and renders", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("PARAMLAB").first()).toBeVisible();
});

test("the mobile order button stays reachable while adjusting the model", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/");
  const calculator = page.locator("#calculator");
  const order = calculator.getByRole("button", { name: /Заказать печать/ });
  await calculator
    .getByRole("tablist")
    .evaluate((list) => list.scrollIntoView());
  await expect(order).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => window.scrollBy(0, 240));
  await expect(order).toBeInViewport({ ratio: 1 });
  await order.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("redirects anonymous visitors to login with their original destination", async ({
  page,
}) => {
  await page.goto("/cabinet/orders?status=active");

  const url = new URL(page.url());
  expect(url.pathname).toBe("/auth/login");
  expect(url.searchParams.get("callbackUrl")).toBe(
    "/cabinet/orders?status=active",
  );
});

test("redirects an expired session cookie to login with its destination", async ({
  context,
  page,
}) => {
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "expired-token",
      domain: "localhost",
      path: "/",
    },
  ]);

  await page.goto("/cabinet/orders?status=active");

  await expect(page).toHaveURL(/\/auth\/login/, { timeout: 10_000 });
  const url = new URL(page.url());
  expect(url.searchParams.get("callbackUrl")).toBe(
    "/cabinet/orders?status=active",
  );
});

test("renders the passwordless auth gateway", async ({ page }) => {
  await page.goto("/auth/login");

  await expect(page.getByText("Вход в ParamLab")).toBeVisible();
  await expect(page.getByLabel("Рабочая или личная почта")).toHaveAttribute(
    "type",
    "email",
  );
  await expect(
    page.getByRole("button", { name: "Получить код" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Войти через Яндекс ID" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "← Вернуться в конфигуратор" }),
  ).toBeVisible();
});
