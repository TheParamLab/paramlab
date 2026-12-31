import { buildLlmsFull, markdownResponse } from "~/lib/llms";

export function GET() {
  return markdownResponse(buildLlmsFull());
}
