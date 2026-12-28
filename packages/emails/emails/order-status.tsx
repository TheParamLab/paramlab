import { APP_CONFIG, env } from "@paramlab/config";
import { Link, Section, Text } from "@react-email/components";

import {
  EmailButton,
  EmailLayout,
  EmailPanel,
  EmailParagraph,
  EmailSpecRow,
} from "../components/email-layout";

export default function OrderStatusEmail({
  customerName = "username",
  orderNumber = 1001,
  statusLabel = "Печатается в термокамере",
  note,
  trackingUrl,
  orderUrl = `${env.APP_URL}/cabinet/orders`,
}: {
  customerName: string;
  orderNumber: number;
  statusLabel: string;
  note?: string | null;
  trackingUrl?: string | null;
  orderUrl?: string;
}) {
  return (
    <EmailLayout
      preview={`Заказ №${orderNumber}: ${statusLabel}`}
      eyebrow="Production telemetry"
      title={
        <>
          Заказ <span className="font-mono text-brand">№{orderNumber}</span>
        </>
      }
      footerNote={
        <>
          Вы получили это письмо, потому что оформили заказ в{" "}
          {APP_CONFIG.shortName}. История этапов и фотоконтроль — в личном
          кабинете.
        </>
      }
    >
      <EmailParagraph>
        Здравствуйте, <strong>{customerName}</strong>!
      </EmailParagraph>
      <EmailParagraph muted>
        Производственный контур обновил этап вашего заказа. Геометрия, материал
        и параметры печати зафиксированы в карте заказа.
      </EmailParagraph>

      <EmailPanel className="my-[22px]">
        <Text className="m-0 font-mono text-[10px] font-bold uppercase leading-[15px] tracking-[1.5px] text-lab-muted">
          Current production stage
        </Text>
        <Text className="m-0 my-[8px] text-[22px] font-bold leading-[28px] text-brand">
          {statusLabel}
        </Text>
        <Text className="m-0 mb-[8px] font-mono text-[10px] font-medium uppercase leading-[15px] tracking-[1px] text-lab-cyan">
          Geometry locked · queue synced
        </Text>
        <EmailSpecRow label="Order" value={`#${orderNumber}`} />
        <EmailSpecRow label="Checkpoint" value="photo control active" accent />
      </EmailPanel>

      {note ? (
        <EmailPanel className="my-[18px]">
          <Text className="m-0 mb-[6px] font-mono text-[10px] font-bold uppercase leading-[15px] tracking-[1.4px] text-lab-cyan">
            Комментарий производства
          </Text>
          <Text className="m-0 text-[14px] leading-[22px] text-lab-text">
            {note}
          </Text>
        </EmailPanel>
      ) : null}

      <Section className="my-[28px] text-center">
        <EmailButton href={orderUrl}>Открыть карту заказа</EmailButton>
      </Section>

      {trackingUrl ? (
        <>
          <EmailParagraph muted className="mb-[8px] mt-0 text-center">
            Отслеживание отправления:
          </EmailParagraph>
          <Section className="rounded-[10px] border border-solid border-lab-border bg-lab-bg px-[12px] py-[10px] text-center">
            <Link
              href={trackingUrl}
              style={{ overflowWrap: "anywhere" }}
              className="font-mono text-[11px] font-bold leading-[17px] text-lab-cyan no-underline"
            >
              {trackingUrl}
            </Link>
          </Section>
        </>
      ) : null}
    </EmailLayout>
  );
}
