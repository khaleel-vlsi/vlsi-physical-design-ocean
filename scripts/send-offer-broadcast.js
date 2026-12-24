/**
 * send-offer-broadcast.js
 * One-time promotional email broadcast for all registered users (paid & non-paid)
 * about the Christmas & New Year 35% OFF Offer (24 Dec 2026 - 3 Jan 2027).
 *
 * Usage:
 *   DRY_RUN=true node scripts/send-offer-broadcast.js
 *   node scripts/send-offer-broadcast.js
 */

const SUPABASE_URL = process.env.SUPABASE_URL || "https://ygcvcyoynmyrplwrpisd.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const FROM_EMAIL = process.env.FROM_EMAIL || "VLSI Physical Design Ocean <noreply@vlsiphysicaldesignocean.com>";
const SITE_URL = process.env.SITE_URL || "https://vlsiphysicaldesignocean.com";
const DRY_RUN = String(process.env.DRY_RUN || "").toLowerCase() === "true";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildEmailHtml({ title, greeting, badgeText, paragraphs, ctaText, ctaUrl }) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#0b0f19;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;color:#e1e3e4;">
  <div style="max-width:600px;margin:32px auto;background:#111827;border:1px solid rgba(89,218,209,0.25);border-radius:16px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#1a2a6c 0%,#0d1535 100%);padding:28px 24px;text-align:center;border-bottom:2px solid #59dad1;">
      <div style="display:inline-block;background:#ffd700;color:#1e1b4b;font-weight:800;font-size:12px;padding:4px 12px;border-radius:999px;margin-bottom:10px;">
        ${badgeText}
      </div>
      <h1 style="margin:0;color:#59dad1;font-size:22px;font-weight:700;">VLSI Physical Design Ocean</h1>
    </div>
    <div style="padding:32px 26px;line-height:1.6;">
      <div style="font-size:18px;font-weight:700;color:#ffffff;margin-bottom:16px;">${greeting}</div>
      ${paragraphs.map((p) => `<p style="font-size:15px;color:#cbd5e1;margin:0 0 16px 0;">${p}</p>`).join("\n      ")}
      <div style="background:rgba(15,23,42,0.85);border:1px solid rgba(250,204,21,0.35);border-radius:12px;padding:16px 18px;margin:20px 0;">
        <div style="color:#ffd700;font-weight:700;font-size:14px;margin-bottom:8px;">🎄 India Plans — 35% OFF (24 Dec 2026 – 3 Jan 2027)</div>
        <div style="color:#e2e8f0;font-size:14px;line-height:1.7;">
          • 1 Month: <strong>₹324</strong> <del style="color:#94a3b8;">₹499</del><br>
          • 2 Months: <strong>₹519</strong> <del style="color:#94a3b8;">₹799</del><br>
          • 3 Months: <strong>₹649</strong> <del style="color:#94a3b8;">₹999</del><br>
          • 6 Months: <strong>₹974</strong> <del style="color:#94a3b8;">₹1,499</del><br>
          • 12 Months: <strong>₹1,169</strong> <del style="color:#94a3b8;">₹1,799</del>
        </div>
      </div>
      <div style="text-align:center;margin:28px 0 8px 0;">
        <a href="${ctaUrl}" style="display:inline-block;background:linear-gradient(135deg,#10b981 0%,#059669 100%);color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:14px 28px;border-radius:999px;">
          ${ctaText}
        </a>
      </div>
    </div>
    <div style="padding:16px 24px;text-align:center;font-size:12px;color:#64748b;border-top:1px solid rgba(255,255,255,0.08);">
      VLSI Physical Design Ocean · <a href="${SITE_URL}" style="color:#59dad1;text-decoration:none;">${SITE_URL}</a>
    </div>
  </div>
</body>
</html>`;
}

async function sendEmail({ to, subject, html, transporter }) {
  if (DRY_RUN) return { ok: true, dryRun: true };

  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM_EMAIL, to: [to], subject, html }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend ${res.status}: ${errText}`);
    }
    return { ok: true };
  }

  if (transporter) {
    await transporter.sendMail({ from: FROM_EMAIL, to, subject, html });
    return { ok: true };
  }

  throw new Error("No RESEND_API_KEY or SMTP credentials configured.");
}

async function fetchAllProfiles() {
  const all = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/profiles?select=id,email,full_name,course_active,course_expiry&order=created_at.asc`;
    const res = await fetch(url, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        Range: `${from}-${from + pageSize - 1}`,
      },
    });
    if (!res.ok) {
      throw new Error(`Supabase profiles fetch failed (${res.status}): ${await res.text()}`);
    }
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

async function main() {
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required.");
  }

  let transporter = null;
  if (!process.env.RESEND_API_KEY && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const nodemailer = await import("nodemailer");
    transporter = nodemailer.default.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || "false").toLowerCase() === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }

  const profiles = await fetchAllProfiles();
  const seenEmails = new Set();
  const users = [];
  for (const p of profiles) {
    const email = (p.email || "").trim().toLowerCase();
    if (!email || !email.includes("@") || seenEmails.has(email)) continue;
    seenEmails.add(email);
    users.push({ ...p, email });
  }

  const paidUsers = users.filter((u) => !!u.course_active);
  const nonPaidUsers = users.filter((u) => !u.course_active);
  console.log(`Loaded ${users.length} unique users (paid=${paidUsers.length}, non-paid=${nonPaidUsers.length}, dryRun=${DRY_RUN}).`);

  let sent = 0;
  let failed = 0;

  for (const u of users) {
    const name = (u.full_name || "Student").trim();
    const isPaid = !!u.course_active;

    const subject = isPaid
      ? "🎄 Extend Your Plan with 35% OFF — Christmas & New Year Offer (Ends 3 Jan)"
      : "🎄 Unlock All Paid Modules with 35% OFF — Christmas & New Year Offer (Ends 3 Jan)";

    const html = isPaid
      ? buildEmailHtml({
          title: subject,
          greeting: `Hi ${name},`,
          badgeText: "35% OFF · CHRISTMAS & NEW YEAR EXTENSION OFFER",
          paragraphs: [
            "Thank you for being an active member of <strong>VLSI Physical Design Ocean</strong>!",
            "Our <strong>Christmas & New Year 35% OFF Offer</strong> is live from <strong>24 Dec 2026 to 3 Jan 2027 (11:59 PM IST)</strong>.",
            "You can extend or upgrade your plan at 35% OFF — <strong>your remaining subscription days will NOT be lost</strong>. The new plan duration is added directly on top of your current expiry date.",
          ],
          ctaText: "⚡ Extend Plan at 35% OFF",
          ctaUrl: `${SITE_URL}/dashboard#plans-pricing-section`,
        })
      : buildEmailHtml({
          title: subject,
          greeting: `Hi ${name},`,
          badgeText: "35% OFF · CHRISTMAS & NEW YEAR OFFER",
          paragraphs: [
            "Our <strong>Christmas & New Year 35% OFF Offer</strong> is live from <strong>24 Dec 2026 to 3 Jan 2027 (11:59 PM IST)</strong>!",
            "Unlock all <strong>Paid Modules (9–59)</strong>, ICC2/Innovus/PrimeTime guides, 500+ interview questions, TCL automation scripts, and placement support starting at just <strong>₹324</strong>.",
          ],
          ctaText: "🚀 Claim 35% OFF Now",
          ctaUrl: `${SITE_URL}/dashboard#plans-pricing-section`,
        });

    try {
      await sendEmail({ to: u.email, subject, html, transporter });
      sent++;
    } catch (err) {
      failed++;
      console.error(`Failed for ${u.email}:`, err.message);
    }

    if (!DRY_RUN) await delay(250);
  }

  console.log(`Broadcast finished: sent=${sent}, failed=${failed}, total=${users.length}`);
}

main().catch((err) => {
  console.error("Fatal broadcast error:", err);
  process.exit(1);
});
