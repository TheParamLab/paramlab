import { APP_CONFIG, env } from "@paramlab/config";
import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Row,
  Section,
  Tailwind,
  Text,
} from "@react-email/components";
import type { CSSProperties, ReactNode } from "react";

import { emailTailwindConfig } from "../tailwind";

const blueprintBackground: CSSProperties = {
  backgroundColor: "#0e1014",
  backgroundImage:
    "linear-gradient(to right, rgba(242, 244, 247, 0.08) 1px, transparent 1px), " +
    "linear-gradient(to bottom, rgba(242, 244, 247, 0.08) 1px, transparent 1px), " +
    "linear-gradient(to right, rgba(0, 209, 255, 0.05) 1px, transparent 1px), " +
    "linear-gradient(to bottom, rgba(0, 209, 255, 0.05) 1px, transparent 1px)",
  backgroundSize: "64px 64px, 64px 64px, 16px 16px, 16px 16px",
};

const appHost = env.APP_URL.replace(/^https?:\/\//, "");
const appNameUpper = APP_CONFIG.shortName.toUpperCase();

function LogoMark() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M16 3 27 9.5v13L16 29 5 22.5v-13L16 3Z"
        stroke="#f2f4f7"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M5 9.5 16 16l11-6.5M16 16v13"
        stroke="#00d1ff"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 15.5v5.2l4.5 2.6v-5.2"
        stroke="#ff5c1a"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EmailLayout({
  preview,
  eyebrow,
  title,
  children,
  footerNote,
}: {
  preview: string;
  eyebrow: string;
  title: ReactNode;
  children: ReactNode;
  footerNote?: ReactNode;
}) {
  return (
    <Html lang="ru">
      <Head />
      <Preview>{preview}</Preview>
      <Tailwind config={emailTailwindConfig}>
        <Body className="mx-auto my-auto bg-lab-bg font-sans text-lab-text">
          <Container className="mx-auto w-full max-w-[640px] px-[14px] py-[28px]">
            <Section className="overflow-hidden rounded-[24px] border border-solid border-lab-border-strong bg-lab-surface">
              <Section
                style={blueprintBackground}
                className="border-b border-solid border-lab-border px-[26px] py-[22px]"
              >
                <Row>
                  <Column className="w-[42px] align-top">
                    <LogoMark />
                  </Column>
                  <Column className="pl-[12px] align-top">
                    <Link
                      href={env.APP_URL}
                      className="text-[18px] font-bold leading-[22px] tracking-[-0.3px] text-lab-text no-underline"
                    >
                      {appNameUpper}
                    </Link>
                    <Text className="m-0 mt-[3px] font-mono text-[10px] font-medium uppercase leading-[14px] tracking-[1.6px] text-lab-cyan">
                      Parametric CAD engine
                    </Text>
                  </Column>
                  <Column align="right" className="align-top">
                    <Text className="m-0 inline-block rounded-[7px] border border-solid border-[#24566a] bg-[#10242d] px-[8px] py-[5px] font-mono text-[9px] font-bold uppercase leading-[11px] tracking-[1px] text-lab-cyan">
                      CAD · 0.1 mm
                    </Text>
                  </Column>
                </Row>

                <Section className="mt-[18px] rounded-[12px] border border-solid border-lab-border bg-[#0d1015] px-[12px] py-[8px]">
                  <Row>
                    <Column className="w-[112px]">
                      <Text className="m-0 font-mono text-[9px] font-bold uppercase leading-[14px] tracking-[1px] text-lab-ready">
                        ● Ready
                      </Text>
                    </Column>
                    <Column align="center">
                      <Text className="m-0 font-mono text-[9px] font-medium uppercase leading-[14px] tracking-[1px] text-lab-muted">
                        {eyebrow}
                      </Text>
                    </Column>
                    <Column align="right" className="w-[92px]">
                      <Text className="m-0 font-mono text-[9px] font-medium uppercase leading-[14px] tracking-[1px] text-lab-muted">
                        ±0.1 mm
                      </Text>
                    </Column>
                  </Row>
                </Section>
              </Section>

              <Section className="px-[28px] pb-[28px] pt-[28px]">
                <Heading
                  as="h1"
                  className="m-0 mb-[18px] text-[28px] font-bold leading-[34px] tracking-[-0.6px] text-lab-text"
                >
                  {title}
                </Heading>
                {children}
              </Section>

              <Section className="border-t border-solid border-lab-border bg-lab-inset px-[28px] py-[14px]">
                <Row>
                  <Column>
                    <Text className="m-0 font-mono text-[9px] font-medium uppercase leading-[14px] tracking-[1px] text-lab-muted">
                      {appNameUpper} · automated dispatch
                    </Text>
                  </Column>
                  <Column align="right">
                    <Link
                      href={env.APP_URL}
                      className="font-mono text-[9px] font-bold uppercase leading-[14px] tracking-[1px] text-lab-cyan no-underline"
                    >
                      {appHost}
                    </Link>
                  </Column>
                </Row>
              </Section>
            </Section>

            <Text className="mb-[6px] mt-[16px] text-center text-[11px] leading-[18px] text-[#687385]">
              {footerNote ??
                `Это автоматическое сообщение от ${APP_CONFIG.shortName}. Пожалуйста, не отвечайте на него.`}
            </Text>
            <Text className="m-0 text-center font-mono text-[9px] uppercase leading-[15px] tracking-[1.4px] text-[#4e5969]">
              Parametric manufacturing · print control · Ozon delivery
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

export function EmailParagraph({
  children,
  muted = false,
  className = "",
}: {
  children: ReactNode;
  muted?: boolean;
  className?: string;
}) {
  return (
    <Text
      className={`my-[12px] text-[15px] leading-[24px] ${
        muted ? "text-lab-muted" : "text-lab-text"
      } ${className}`}
    >
      {children}
    </Text>
  );
}

export function EmailPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Section
      className={`my-[18px] rounded-[16px] border border-solid border-lab-border bg-lab-inset px-[18px] py-[16px] ${className}`}
    >
      {children}
    </Section>
  );
}

export function EmailButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Button
      href={href}
      style={{ boxShadow: "0 0 24px rgba(255, 92, 26, 0.28)" }}
      className="box-border inline-block rounded-[12px] border border-solid border-brand-soft bg-brand px-[24px] py-[13px] text-center font-mono text-[13px] font-bold uppercase leading-[16px] tracking-[0.8px] text-brand-foreground no-underline"
    >
      {children}
    </Button>
  );
}

export function EmailSpecRow({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  accent?: boolean;
}) {
  return (
    <Row>
      <Column className="py-[7px]">
        <Text className="m-0 font-mono text-[10px] font-medium uppercase leading-[15px] tracking-[1px] text-lab-muted">
          {label}
        </Text>
      </Column>
      <Column align="right" className="py-[7px]">
        <Text
          className={`m-0 font-mono text-[12px] font-bold leading-[16px] ${
            accent ? "text-brand" : "text-lab-text"
          }`}
        >
          {value}
        </Text>
      </Column>
    </Row>
  );
}
