// SMTP sending via Bun's built-in API is not available; use nodemailer.
import nodemailer from "nodemailer"

export interface MailerOptions {
  host: string
  port: number
  user: string
  pass: string
  from: string
}

export async function sendKindleEmail(
  opts: MailerOptions,
  to: string,
  subject: string,
  attachments: { filename: string; content: Buffer }[],
) {
  const transport = nodemailer.createTransport({
    host: opts.host,
    port: opts.port,
    secure: opts.port === 465,
    auth: { user: opts.user, pass: opts.pass },
  })
  await transport.sendMail({
    from: opts.from || opts.user,
    to,
    subject,
    text: "Sent by paperdeck",
    attachments,
  })
  transport.close()
}
