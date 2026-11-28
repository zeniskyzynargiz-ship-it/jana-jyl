import nodemailer, { type Transporter } from "nodemailer";

/**
 * Email via SMTP (default: Gmail with an app password).
 * Env: SMTP_USER, SMTP_PASS, optional SMTP_HOST/SMTP_PORT/MAIL_FROM.
 * MAIL_DEV=1 (local testing only, never on the live site) prints mails to the server log instead.
 */
export const mailDev = () => process.env.MAIL_DEV === "1";
export const mailEnabled = () => mailDev() || !!(process.env.SMTP_USER && process.env.SMTP_PASS);

let transport: Transporter | null = null;
function tx() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

export async function sendCodeMail(to: string, code: string, purpose: "verify" | "reset", lang: "kk" | "ru") {
  const ru = lang === "ru";
  const subject =
    purpose === "verify"
      ? ru ? `Код подтверждения: ${code}` : `Растау коды: ${code}`
      : ru ? `Код для смены пароля: ${code}` : `Құпиясөзді өзгерту коды: ${code}`;
  const line =
    purpose === "verify"
      ? ru ? "Ваш код для подтверждения почты в Jaña Jyl Party:" : "Jaña Jyl Party сайтында поштаңызды растау коды:"
      : ru ? "Код для смены пароля в Jaña Jyl Party:" : "Jaña Jyl Party сайтында құпиясөзді өзгерту коды:";
  const tail = ru
    ? "Код действует 15 минут. Если это были не вы, просто проигнорируйте письмо."
    : "Код 15 минут жарамды. Бұл сіз болмасаңыз, хатты елемеңіз.";
  const text = `${line}\n\n${code}\n\n${tail}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;background:#0b1630;color:#f5f7ff;border-radius:16px">
<h2 style="margin:0 0 12px">🎄 Jaña Jyl Party</h2><p>${line}</p>
<div style="font-size:34px;font-weight:700;letter-spacing:8px;color:#f4cf8a;margin:18px 0">${code}</div>
<p style="color:#93a1c6;font-size:13px">${tail}</p></div>`;

  if (mailDev()) {
    console.log(`[MAIL_DEV] to=${to} purpose=${purpose} code=${code}`);
    return;
  }
  await tx().sendMail({
    from: process.env.MAIL_FROM || `Jaña Jyl Party <${process.env.SMTP_USER}>`,
    to,
    subject,
    text,
    html,
  });
}

/** Short bilingual notice with a link back to the site. */
export async function sendNoticeMail(to: string, kk: string, ru: string, link: string) {
  if (mailDev()) {
    console.log(`[MAIL_DEV] to=${to} purpose=notice text=${kk}`);
    return;
  }
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  await tx().sendMail({
    from: process.env.MAIL_FROM || `Jaña Jyl Party <${process.env.SMTP_USER}>`,
    to,
    subject: kk.length > 90 ? kk.slice(0, 87) + "…" : kk,
    text: `${kk}\n${ru}\n\n${link}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:440px;margin:auto;padding:24px;background:#0b1630;color:#f5f7ff;border-radius:16px">
<h2 style="margin:0 0 12px">🎄 Jaña Jyl Party</h2><p>${esc(kk)}</p><p style="color:#93a1c6">${esc(ru)}</p>
<p><a href="${esc(link)}" style="display:inline-block;padding:12px 18px;background:#c8202f;color:#fff;border-radius:12px;text-decoration:none;font-weight:700">Ашу / Открыть</a></p></div>`,
  });
}
