import { buildServiceMarkdown, markdownResponse } from "~/lib/llms";

export function GET() {
  return markdownResponse(buildServiceMarkdown());
}
