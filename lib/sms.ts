// Sends Z-Swap's text messages. SMS is always sent ALONGSIDE email, never
// instead of it, and a failed SMS must never break registration, payment or
// matching: every error is caught and logged here.
//
// Switched on by Vercel environment variables:
//   SMS_PROVIDER   "africastalking" (more providers can be added below)
//   SMS_API_KEY    the provider's API key
//   SMS_USERNAME   provider account username (Africa's Talking needs it)
//   SMS_SENDER_ID  the registered sender name people see, e.g. ZSWAP
// If SMS_PROVIDER or SMS_API_KEY is missing, nothing is sent.

// 0977123456 / 260977123456 / +260977123456  ->  +260977123456
export function toInternational(phone: string | null | undefined): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (/^0\d{9}$/.test(digits)) return "+260" + digits.slice(1);
  if (/^260\d{9}$/.test(digits)) return "+" + digits;
  return null;
}

// Keep messages to one SMS (160 plain characters) where possible.
function tidy(message: string) {
  return message.replace(/\s+/g, " ").trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-");
}

async function sendViaAfricasTalking(to: string, message: string) {
  const username = process.env.SMS_USERNAME;
  if (!username) throw new Error("SMS_USERNAME is not set");
  const host = username === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
  const body = new URLSearchParams({ username, to, message });
  if (process.env.SMS_SENDER_ID) body.set("from", process.env.SMS_SENDER_ID);

  const res = await fetch(`https://${host}/version1/messaging`, {
    method: "POST",
    headers: {
      apiKey: process.env.SMS_API_KEY as string,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const json: any = await res.json().catch(() => null);
  const recipient = json?.SMSMessageData?.Recipients?.[0];
  if (!res.ok || !recipient || !["Success", "Sent", "Queued"].includes(String(recipient.status))) {
    throw new Error(`Africa's Talking ${res.status}: ${JSON.stringify(json?.SMSMessageData ?? json)}`);
  }
}

export function smsEnabled() {
  return Boolean(process.env.SMS_PROVIDER && process.env.SMS_API_KEY);
}

// Returns true if the SMS was accepted by the provider. Never throws.
export async function sendSms(phone: string | null | undefined, message: string): Promise<boolean> {
  if (!smsEnabled()) return false;
  const to = toInternational(phone);
  if (!to) {
    console.warn("[sms] skipped: invalid phone number");
    return false;
  }
  const text = tidy(message);
  try {
    switch ((process.env.SMS_PROVIDER || "").toLowerCase()) {
      case "africastalking":
        await sendViaAfricasTalking(to, text);
        break;
      default:
        console.error(`[sms] unknown SMS_PROVIDER "${process.env.SMS_PROVIDER}"`);
        return false;
    }
    return true;
  } catch (e) {
    console.error("[sms] send failed:", String(e));
    return false;
  }
}
