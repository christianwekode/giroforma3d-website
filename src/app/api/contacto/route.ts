import { sendMail } from "@/lib/mail/send";
import { contactMail } from "@/lib/mail/templates";
import { receiveRequest, respond } from "@/lib/requests/receive";
import { contactRequestSchema } from "@/lib/requests/schema";

export const maxDuration = 30;

export function POST(request: Request) {
  return respond(async () => {
    const received = await receiveRequest(request, contactRequestSchema);
    if (!received) return;
    await sendMail(contactMail(received.data, received.file));
  });
}
