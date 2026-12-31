import { buildLlmsIndex, markdownResponse } from "~/lib/llms";

export function GET() {
  return markdownResponse(buildLlmsIndex());
}
