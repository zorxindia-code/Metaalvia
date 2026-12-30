import "server-only";
import nodemailer from "nodemailer";
import { formatTime } from "./format";

function createTransport() {
  const port = Number(process.env.SMTP_PORT ?? 1025);
  const user = process.env.SMTP_USER;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "localhost",
    port,
    secure: port === 465,
    // Never send real credentials over an unencrypted connection.
    requireTLS: Boolean(user) && port !== 465,
    auth: user ? { user, pass: process.env.SMTP_PASSWORD } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

const fixedInbox = () => process.env.MAIL_TO?.trim();

/** Where an admin's code goes: always MAIL_TO when it's set, online too. */
export const adminCodeRecipient = (email: string) => fixedInbox() || email;

/** Where a user's sign-up code goes. MAIL_TO gets it only while testing. */
export function codeRecipient(email: string) {
  // Never in production: people must prove that the address is theirs.
  if (process.env.NODE_ENV === "production") return email;
  return fixedInbox() || email;
}

export const sendLoginCode = (email: string, code: string, minutes: number) =>
  sendCode(adminCodeRecipient(email), code, minutes, {
    subject: "Your Metaalvia admin sign-in code",
    label: "Your admin sign-in code",
    warning:
      "If you didn't try to sign in, someone knows your password. Change it now.",
  });

export const sendSignupCode = (email: string, code: string, minutes: number) =>
  sendCode(codeRecipient(email), code, minutes, {
    subject: "Your Metaalvia sign-up code",
    label: "Your sign-up code",
    warning: "If you didn't try to sign up, you can ignore this email.",
  });

async function sendCode(
  to: string,
  code: string,
  minutes: number,
  text: { subject: string; label: string; warning: string },
) {
  await createTransport().sendMail({
    from: process.env.MAIL_FROM ?? "Metaalvia <no-reply@metaalvia.test>",
    to,
    // With the same subject each time, Gmail hides a new code under the old one.
    subject: `${text.subject}, ${formatTime(new Date().toISOString())}`,
    text: [
      `${text.label}: ${code}`,
      "",
      `It works once and expires in ${minutes} minutes.`,
      text.warning,
    ].join("\n"),
    html: `
      <div style="background:#eef2f0;padding:40px 16px;font-family:Arial,Helvetica,sans-serif;color:#10231f">
        <div style="max-width:440px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
          <p style="margin:0 0 24px;font-weight:bold">Metaalvia</p>
          <p style="margin:0 0 12px">${text.label}:</p>
          <p style="margin:0 0 24px;font-size:36px;font-weight:bold;letter-spacing:8px;color:#a34f1c">${code}</p>
          <p style="margin:0 0 12px">It works once and expires in ${minutes} minutes.</p>
          <p style="margin:0;color:#52645f;font-size:14px">${text.warning}</p>
        </div>
      </div>`,
  });
}
