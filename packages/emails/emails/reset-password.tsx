import { APP_CONFIG, env } from "@paramlab/config";
import { Link, Section, Text } from "@react-email/components";

import {
  EmailButton,
  EmailLayout,
  EmailPanel,
  EmailParagraph,
  EmailSpecRow,
} from "../components/email-layout";

export default function ResetPasswordEmail({
  resetLink = `${env.APP_URL}/auth/reset-password?token=abc123`,
}: {
  resetLink?: string;
}) {
  return (
    <EmailLayout
      preview={`Сброс пароля — ${APP_CONFIG.shortName}`}
      eyebrow="Credential reset request"
      title={
        <>
          Сброс пароля в{" "}
          <span className="text-brand">{APP_CONFIG.shortName}</span>
        </>
      }
      footerNote={`Это автоматическое сообщение от ${APP_CONFIG.shortName}. Если вы не запрашивали сброс пароля, просто проигнорируйте его.`}
    >
      <EmailParagraph muted>
        Мы получили запрос на сброс пароля. Нажмите кнопку ниже и задайте новый
        пароль — старая ссылка перестанет работать после использования.
      </EmailParagraph>

      <EmailPanel>
        <Text className="m-0 mb-[8px] font-mono text-[10px] font-bold uppercase leading-[15px] tracking-[1.4px] text-lab-cyan">
          Параметры безопасного окна
        </Text>
        <EmailSpecRow label="Session" value="single use" />
        <EmailSpecRow label="Expires" value="60 min" accent />
      </EmailPanel>

      <Section className="my-[28px] text-center">
        <EmailButton href={resetLink}>Сбросить пароль</EmailButton>
      </Section>

      <EmailParagraph muted className="mb-[8px] mt-0 text-center">
        Или откройте ссылку вручную:
      </EmailParagraph>
      <Section className="rounded-[10px] border border-solid border-lab-border bg-lab-bg px-[12px] py-[10px] text-center">
        <Link
          href={resetLink}
          style={{ overflowWrap: "anywhere" }}
          className="font-mono text-[11px] font-bold leading-[17px] text-lab-cyan no-underline"
        >
          {resetLink}
        </Link>
      </Section>

      <EmailParagraph muted className="mb-0 mt-[18px]">
        Если запрос отправили не вы, пароль останется прежним. Для спокойствия
        можно завершить активные сеансы и включить вход по одноразовому коду.
      </EmailParagraph>
    </EmailLayout>
  );
}
