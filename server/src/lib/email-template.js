"use strict";

function escHtml(val) {
    return String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function buildAddressLink(address, color = "#0284c7") {
    const clean = String(address || "").trim();
    if (!clean)
        return "";
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
    return `<a href="${escHtml(mapUrl)}" target="_blank" rel="noopener noreferrer" style="color:${color};text-decoration:underline;font-weight:600;">${escHtml(clean)}</a>`;
}

/**
 * Builds a clean, executive, responsive HTML email with consistent CorporateMart branding.
 */
function buildBrandedEmail({
    companyName = "corporate-mart",
    companyAddress = "Office No. 405, Shivalik Abaise, Near Shivalik Square-01, Anand Nagar, Ahmedabad - 380051",
    title,
    subtitle = "",
    hasLogoCid = false,
    greeting = "",
    intro = "",
    details = [],
    bodyHtml = "",
    ctaLabel = "",
    ctaUrl = "",
    signOff = "Human Resources Department",
    footerNote = "This is an automated communication. Please do not reply directly unless requested by HR.",
}) {
    const safeCompany = escHtml(companyName);
    const safeAddress = escHtml(companyAddress);
    const safeTitle = escHtml(title);
    const safeSubtitle = escHtml(subtitle);

    const detailsBlock = Array.isArray(details) && details.length > 0
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin:18px 0;border-collapse:separate;">
            <tbody>
              ${details
                  .filter((d) => d && d.label)
                  .map(
                      (d, i) => `<tr>
                        <td style="padding:10px 14px;font-size:13px;color:#475569;font-weight:600;width:40%;${i > 0 ? "border-top:1px solid #e2e8f0;" : ""}">${escHtml(d.label)}</td>
                        <td style="padding:10px 14px;font-size:13px;color:#0f172a;font-weight:600;${i > 0 ? "border-top:1px solid #e2e8f0;" : ""}">${d.rawHtml ? d.value : escHtml(d.value)}</td>
                      </tr>`
                  )
                  .join("")}
            </tbody>
          </table>`
        : "";

    const ctaBlock = ctaLabel && ctaUrl
        ? `<div style="text-align:center;margin:24px 0 18px;">
            <a href="${escHtml(ctaUrl)}" style="display:inline-block;background:#0284c7;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:10px;font-size:14px;letter-spacing:0.01em;">${escHtml(ctaLabel)}</a>
          </div>
          <p style="margin:0 0 16px;font-size:12px;color:#64748b;word-break:break-all;">If the button above does not work, copy and open this link:<br/><a href="${escHtml(ctaUrl)}" style="color:#0284c7;">${escHtml(ctaUrl)}</a></p>`
        : "";

    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:'Segoe UI',Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;">
    <tr>
      <td style="background:#0f172a;padding:24px 26px;border-radius:14px 14px 0 0;text-align:center;border-bottom:3px solid #0284c7;">
        ${hasLogoCid
            ? `<img src="cid:corporatemart-logo" alt="${safeCompany}" style="height:34px;width:auto;margin-bottom:8px;" />`
            : `<div style="font-size:19px;font-weight:800;color:#ffffff;letter-spacing:-0.01em;">${safeCompany}</div>`}
        <div style="font-size:15px;font-weight:700;color:#ffffff;margin-top:6px;">${safeTitle}</div>
        ${safeSubtitle ? `<div style="font-size:12px;color:#7dd3fc;margin-top:3px;letter-spacing:0.04em;text-transform:uppercase;">${safeSubtitle}</div>` : ""}
      </td>
    </tr>
    <tr>
      <td style="background:#ffffff;border:1px solid #e2e8f0;border-top:none;padding:26px 26px 22px;border-radius:0 0 14px 14px;font-size:14px;line-height:1.65;color:#1e293b;">
        ${greeting ? `<p style="margin:0 0 14px;">${greeting}</p>` : ""}
        ${intro ? `<p style="margin:0 0 14px;">${intro}</p>` : ""}
        ${detailsBlock}
        ${bodyHtml}
        ${ctaBlock}
        <div style="margin-top:22px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;color:#475569;">
          Warm regards,<br/>
          <strong style="color:#0f172a;">${escHtml(signOff)}</strong><br/>
          <span>${safeCompany}</span>
          ${safeAddress ? `<div style="font-size:11.5px;color:#64748b;margin-top:4px;">${buildAddressLink(companyAddress)}</div>` : ""}
        </div>
        ${footerNote ? `<p style="margin:14px 0 0;font-size:11px;color:#94a3b8;">${escHtml(footerNote)}</p>` : ""}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

module.exports = {
    escHtml,
    buildAddressLink,
    buildBrandedEmail,
};
