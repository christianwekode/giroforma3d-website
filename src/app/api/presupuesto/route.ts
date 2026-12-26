import { sendMail } from "@/lib/mail/send";
import { quoteMail } from "@/lib/mail/templates";
import { toPricing } from "@/lib/pricing/config";
import { loadConfig } from "@/lib/pricing/load";
import { calculateQuote } from "@/lib/pricing/quote";
import { RequestError, receiveRequest, respond } from "@/lib/requests/receive";
import { quoteRequestSchema } from "@/lib/requests/schema";

export const maxDuration = 30;

export function POST(request: Request) {
  return respond(async () => {
    const received = await receiveRequest(request, quoteRequestSchema);
    if (!received) return;
    const { data, file } = received;
    if (!file) throw new RequestError("Falta el archivo 3D.");
    // El precio se vuelve a calcular aquí con las tarifas del servidor.
    const config = await loadConfig();
    const quote = data.estimate && calculateQuote(data.estimate, data.options, toPricing(config));
    await sendMail(quoteMail(data, file, quote, config));
  });
}
