import { devices } from "~/app/devices/catalog";
import { buildDeviceMarkdown, markdownResponse } from "~/lib/llms";

export function generateStaticParams() {
  return devices.map(({ slug }) => ({ slug }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const device = devices.find((item) => item.slug === slug);
  if (!device) {
    return new Response("Markdown-версия не найдена\n", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return markdownResponse(buildDeviceMarkdown(device));
}
