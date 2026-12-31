import { buildDevicesIndexMarkdown, markdownResponse } from "~/lib/llms";

export function GET() {
  return markdownResponse(buildDevicesIndexMarkdown());
}
