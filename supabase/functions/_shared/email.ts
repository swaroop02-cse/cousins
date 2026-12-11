import nodemailer from "npm:nodemailer@6.9.16";

interface SendEmailParams {
  to: string | string[];
  subject: string;
  html: string;
}

export async function sendBrandedEmail({ to, subject, html }: SendEmailParams): Promise<{
  sent: boolean;
  provider: string;
  error?: string;
}> {
  const gmailUser = Deno.env.get("GMAIL_USER");
  const gmailAppPassword = Deno.env.get("GMAIL_APP_PASSWORD");

  if (gmailUser && gmailAppPassword) {
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: gmailAppPassword.replace(/\s+/g, ""),
        },
      });

      await transporter.sendMail({
        from: `Cousins Forever ❤️ <${gmailUser}>`,
        to: Array.isArray(to) ? to.join(", ") : to,
        subject,
        html,
      });

      return { sent: true, provider: "gmail" };
    } catch (err) {
      return {
        sent: false,
        provider: "gmail",
        error: err instanceof Error ? err.message : "Gmail SMTP send failed",
      };
    }
  }

  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL") || "Cousins Forever <onboarding@resend.dev>";

  if (!apiKey) {
    return {
      sent: false,
      provider: "none",
      error: "No email provider configured (set GMAIL_USER + GMAIL_APP_PASSWORD or RESEND_API_KEY).",
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    return { sent: false, provider: "resend", error: text };
  }

  return { sent: true, provider: "resend" };
}

export function renderInvitationEmail(params: {
  invitedName: string;
  inviterName: string;
  acceptUrl: string;
  expiresHours: number;
}): string {
  return `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:0;background:#F7F1E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#3B2A20;">
      <div style="max-width:560px;margin:32px auto;background:#FFFFFF;border:1px solid #E8DFD1;border-radius:16px;overflow:hidden;">
        <div style="padding:28px 32px;background:linear-gradient(135deg,#F7F1E8 0%,#EFE6D9 100%);border-bottom:1px solid #E8DFD1;">
          <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#3B2A20;">COUSINS FOREVER ❤️</div>
          <div style="font-size:13px;color:#76675C;margin-top:4px;">Our Memories. Our People. Our Forever.</div>
        </div>
        <div style="padding:32px;">
          <h1 style="margin:0 0 12px;font-size:22px;color:#3B2A20;">You're Invited, ${params.invitedName}!</h1>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#5A4B41;">
            <strong>${params.inviterName}</strong> has invited you to join our private family photography gallery.
            Share childhood throwbacks, family celebrations, and favorite memories in a space made just for us.
          </p>
          <div style="margin:28px 0;">
            <a href="${params.acceptUrl}" style="display:inline-block;background:#B5573A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:13px 26px;border-radius:999px;">
              Accept Private Invitation
            </a>
          </div>
          <p style="margin:0 0 8px;font-size:13px;color:#76675C;">
            This personal invitation link is single-use and expires in <strong>${params.expiresHours} hours</strong>.
          </p>
          <p style="margin:0;font-size:12px;color:#8D7E73;word-break:break-all;">
            If the button doesn't work, copy this link: ${params.acceptUrl}
          </p>
        </div>
        <div style="padding:16px 32px;background:#F7F1E8;border-top:1px solid #E8DFD1;font-size:12px;color:#76675C;">
          Private Family Gallery – Invitation Only.
        </div>
      </div>
    </body>
  </html>`;
}

export function renderAnnouncementEmail(params: {
  title: string;
  body: string;
  category: string;
  appUrl: string;
}): string {
  return `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:0;background:#F7F1E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#3B2A20;">
      <div style="max-width:560px;margin:32px auto;background:#FFFFFF;border:1px solid #E8DFD1;border-radius:16px;overflow:hidden;">
        <div style="padding:24px 32px;background:#F7F1E8;border-bottom:1px solid #E8DFD1;">
          <div style="font-size:18px;font-weight:700;color:#3B2A20;">COUSINS FOREVER ❤️</div>
          <div style="font-size:12px;color:#B5573A;text-transform:uppercase;letter-spacing:0.08em;margin-top:4px;">Family ${params.category}</div>
        </div>
        <div style="padding:32px;">
          <h2 style="margin:0 0 12px;font-size:20px;color:#3B2A20;">${params.title}</h2>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#5A4B41;white-space:pre-line;">${params.body}</p>
          <a href="${params.appUrl}/home" style="display:inline-block;background:#B5573A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:11px 22px;border-radius:999px;">
            Open Family Gallery
          </a>
        </div>
      </div>
    </body>
  </html>`;
}
