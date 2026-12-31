import { APP_CONFIG } from "@paramlab/config";
import { Text } from "@react-email/components";

import {
  EmailLayout,
  EmailPanel,
  EmailParagraph,
} from "../components/email-layout";

export default function OtpSignInEmail({
  otp = "123456",
  isSignUp = false,
  expiresInMinutes,
}: {
  otp: string;
  isSignUp?: boolean;
  expiresInMinutes: number;
}) {
  const action = isSignUp ? "Регистрация" : "Вход";
  const actionGenitive = isSignUp ? "регистрации" : "входа";
  const actionAccusative = isSignUp ? "регистрацию" : "вход";

  return (
    <EmailLayout
      preview={`Ваш код для ${actionGenitive} — ${APP_CONFIG.shortName}`}
      eyebrow="Secure access protocol"
      title={
        <>
          {action} в <span className="text-brand">{APP_CONFIG.shortName}</span>
        </>
      }
      footerNote="Если вы не запрашивали этот код, просто проигнорируйте письмо: доступ без кода невозможен."
    >
      <EmailParagraph muted>
        Введите одноразовый код, чтобы завершить {actionAccusative}. Он
        действителен в течение {expiresInMinutes} минут.
      </EmailParagraph>

      <EmailPanel className="my-[24px] px-[20px] py-[22px] text-center">
        <Text className="m-0 font-mono text-[10px] font-bold uppercase leading-[15px] tracking-[1.6px] text-lab-muted">
          One-time access code
        </Text>
        <Text className="m-0 my-[10px] font-mono text-[42px] font-bold leading-[48px] tracking-[8px] text-brand">
          {otp}
        </Text>
        <Text className="m-0 font-mono text-[10px] font-medium uppercase leading-[15px] tracking-[1.2px] text-lab-cyan">
          TTL · {expiresInMinutes} min
        </Text>
      </EmailPanel>

      <EmailParagraph muted className="mb-0">
        Никому не передавайте этот код — даже если вас попросят от имени
        поддержки. Сотрудники {APP_CONFIG.shortName} никогда не запрашивают
        одноразовые коды.
      </EmailParagraph>
    </EmailLayout>
  );
}
