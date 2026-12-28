import { devices } from "../apps/web/src/app/devices/catalog";
import { db } from "../packages/db/src/client";
import { notifyPending } from "../packages/db/src/device-alerts";

const [slug, mode, ...extra] = process.argv.slice(2);
const device = devices.find((d) => d.slug === slug);
if (!device || (mode !== undefined && mode !== "--send") || extra.length) {
  throw new Error("bun scripts/device-launch.ts smart-funnel [--send]");
}

if (!mode) {
  console.log(
    "Проверка без отправки",
    device.name,
    device.purchaseUrl ?? "Продажи закрыты",
    await notifyPending(db, device.slug),
  );
} else {
  if (!device.purchaseUrl)
    throw new Error("Сначала опубликуйте ссылку на покупку в каталоге.");
  const url = new URL(device.purchaseUrl);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Проверьте ссылку на покупку.");
  const { env } = await import("../packages/emails/env");
  const { postboxConfigured } = await import("../packages/emails/postbox");
  const { resend, sendEmailHtml } = await import("../packages/emails/send");
  if (
    env.EMAIL_SANDBOX_ENABLED ||
    !env.EMAIL_FROM ||
    !(postboxConfigured || resend)
  ) {
    throw new Error(
      "Проверьте EMAIL_FROM и почтового провайдера. Рассылка через sandbox отключена.",
    );
  }
  const link = url.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  const name = device.name
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  console.log(
    await notifyPending(db, device.slug, async (email) => {
      await sendEmailHtml({
        to: [email],
        subject: `${device.name} уже в продаже · ParamLab`,
        html: `<div style="font:16px/1.6 Arial,sans-serif;max-width:560px;margin:auto;color:#17191c"><b>PARAMLAB</b><h1>${name} уже в продаже</h1><p>Вы просили сообщить, когда устройство можно будет купить. Продажи открыты! Цена, комплектация и условия заказа доступны на странице товара.</p><p><a style="display:inline-block;background:#ff6925;color:#111;padding:12px 22px;border-radius:10px;text-decoration:none" href="${link}">Перейти к покупке</a></p><small>Это разовое уведомление по вашей заявке на paramlab.ru.</small></div>`,
      });
      await new Promise((resolve) => setTimeout(resolve, 600));
    }),
  );
}
