import { APP_CONFIG, env } from "@paramlab/config";
import { Link, Section, Text } from "@react-email/components";

import {
  EmailButton,
  EmailLayout,
  EmailPanel,
  EmailParagraph,
  EmailSpecRow,
} from "../components/email-layout";

export default function WelcomeEmail({
  username = "username",
}: {
  username: string;
}) {
  return (
    <EmailLayout
      preview={`Добро пожаловать в ${APP_CONFIG.shortName}`}
      eyebrow="User profile initialized"
      title={
        <>
          Добро пожаловать в{" "}
          <span className="text-brand">{APP_CONFIG.shortName}</span>
        </>
      }
      footerNote={
        <>
          Это письмо отправлено для аккаунта{" "}
          <span className="text-lab-text">{username}</span>. Если вы не
          создавали аккаунт в {APP_CONFIG.shortName}, просто проигнорируйте его.
        </>
      }
    >
      <EmailParagraph>
        Здравствуйте, <strong>{username}</strong>!
      </EmailParagraph>
      <EmailParagraph muted>
        Аккаунт успешно создан. Теперь вам доступна библиотека готовых
        CAD-моделей, контроль производства и история заказов — без
        индивидуального проектирования и лишней переписки.
      </EmailParagraph>

      <EmailPanel>
        <Text className="m-0 mb-[8px] font-mono text-[10px] font-bold uppercase leading-[15px] tracking-[1.4px] text-lab-cyan">
          Рабочий контур активирован
        </Text>
        <EmailSpecRow label="CAD library" value="готовые модели" accent />
        <EmailSpecRow label="Print control" value="этапы и фотоконтроль" />
        <EmailSpecRow label="Delivery" value="отгрузка через Ozon" />
      </EmailPanel>

      <Section className="my-[28px] text-center">
        <EmailButton href={env.APP_URL}>Открыть лабораторию</EmailButton>
      </Section>

      <EmailParagraph muted className="mb-[8px] mt-0 text-center">
        Если кнопка не сработала, откройте ссылку вручную:
      </EmailParagraph>
      <Section className="rounded-[10px] border border-solid border-lab-border bg-lab-bg px-[12px] py-[10px] text-center">
        <Link
          href={env.APP_URL}
          style={{ overflowWrap: "anywhere" }}
          className="font-mono text-[12px] font-bold leading-[18px] text-lab-cyan no-underline"
        >
          {env.APP_URL}
        </Link>
      </Section>
    </EmailLayout>
  );
}
