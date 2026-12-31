import type { MetadataRoute } from "next";
import { SITE_URL } from "~/components/landing/data";

const publicCrawlRule = {
  allow: "/",
  disallow: ["/api/"],
};

const llmUserAgents = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "YandexAdditional",
  "YandexAdditionalBot",
  "Google-Extended",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "Amazonbot",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", ...publicCrawlRule },
      { userAgent: llmUserAgents, ...publicCrawlRule },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
