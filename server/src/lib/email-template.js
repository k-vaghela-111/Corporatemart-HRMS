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
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin:18px 0;border-collapse:separate;table-layout:fixed;">
            <tbody>
              ${details
                  .filter((d) => d && d.label)
                  .map(
                      (d, i) => `<tr>
                        <td class="cm-detail-label" style="padding:10px 14px;font-size:13px;color:#475569;font-weight:600;width:40%;vertical-align:top;word-break:break-word;${i > 0 ? "border-top:1px solid #e2e8f0;" : ""}">${escHtml(d.label)}</td>
                        <td class="cm-detail-val" style="padding:10px 14px;font-size:13px;color:#0f172a;font-weight:600;width:60%;vertical-align:top;word-break:break-word;${i > 0 ? "border-top:1px solid #e2e8f0;" : ""}">${d.rawHtml ? d.value : escHtml(d.value)}</td>
                      </tr>`
                  )
                  .join("")}
            </tbody>
          </table>`
        : "";

    const ctaBlock = ctaLabel && ctaUrl
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 16px;">
            <tr>
              <td align="center">
                <a href="${escHtml(ctaUrl)}" class="cm-cta" style="display:inline-block;background:#0284c7;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:10px;font-size:14px;line-height:1.2;letter-spacing:0.01em;box-sizing:border-box;max-width:100%;">${escHtml(ctaLabel)}</a>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;overflow-wrap:anywhere;">If the button above does not work, copy and open this link:<br/><a href="${escHtml(ctaUrl)}" style="color:#0284c7;word-break:break-all;">${escHtml(ctaUrl)}</a></p>`
        : "";

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <meta name="x-apple-disable-message-reformatting"/>
  <style>
    @media only screen and (max-width: 600px) {
      .cm-outer { padding: 12px 8px !important; }
      .cm-header { padding: 20px 16px !important; }
      .cm-body { padding: 20px 16px 18px !important; font-size: 13.5px !important; }
      .cm-logo { width: 156px !important; height: auto !important; }
      .cm-detail-label { display: block !important; width: 100% !important; box-sizing: border-box !important; padding: 10px 12px 2px !important; }
      .cm-detail-val { display: block !important; width: 100% !important; box-sizing: border-box !important; padding: 2px 12px 10px !important; border-top: none !important; }
      .cm-cta { display: block !important; width: 100% !important; text-align: center !important; padding: 13px 16px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,Helvetica,sans-serif;color:#0f172a;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:#f1f5f9;">
    <tr>
      <td align="center" class="cm-outer" style="padding:20px 12px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;">
          <tr>
            <td class="cm-header" align="center" style="background:#0f172a;padding:22px 24px;border-radius:14px 14px 0 0;text-align:center;border-bottom:3px solid #0284c7;">
              ${hasLogoCid
                  ? `<img src="cid:corporatemart-logo" alt="${safeCompany}" width="180" height="30" class="cm-logo" style="display:block;margin:0 auto 10px;width:180px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;font-size:16px;font-weight:700;color:#ffffff;" />`
                  : `<div style="font-size:19px;font-weight:800;color:#ffffff;letter-spacing:-0.01em;margin-bottom:6px;">${safeCompany}</div>`}
              <div style="font-size:15px;font-weight:700;color:#ffffff;line-height:1.35;margin-top:4px;">${safeTitle}</div>
              ${safeSubtitle ? `<div style="font-size:11.5px;color:#7dd3fc;margin-top:4px;letter-spacing:0.04em;text-transform:uppercase;line-height:1.35;">${safeSubtitle}</div>` : ""}
            </td>
          </tr>
          <tr>
            <td class="cm-body" style="background:#ffffff;border:1px solid #e2e8f0;border-top:none;padding:24px 24px 20px;border-radius:0 0 14px 14px;font-size:14px;line-height:1.65;color:#1e293b;word-break:break-word;overflow-wrap:anywhere;">
              ${greeting ? `<p style="margin:0 0 14px;">${greeting}</p>` : ""}
              ${intro ? `<p style="margin:0 0 14px;">${intro}</p>` : ""}
              ${detailsBlock}
              ${bodyHtml}
              ${ctaBlock}
              <div style="margin-top:22px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;line-height:1.55;color:#475569;">
                Warm regards,<br/>
                <strong style="color:#0f172a;">${escHtml(signOff)}</strong><br/>
                <span>${safeCompany}</span>
                ${safeAddress ? `<div style="font-size:11.5px;color:#64748b;margin-top:4px;word-break:break-word;">${buildAddressLink(companyAddress)}</div>` : ""}
              </div>
              ${footerNote ? `<p style="margin:14px 0 0;font-size:11px;line-height:1.45;color:#94a3b8;">${escHtml(footerNote)}</p>` : ""}
            </td>
          </tr>
        </table>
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
