/**
 * TechZone Customer Portal - Shared page renderer
 * Handles: orders, laptops, warranty, invoices, requests, profile, settings
 */
document.addEventListener("DOMContentLoaded", function () {
  "use strict";

  const API_URL = "/api/method/laptop.techzone_app.customer_dashboard.get_dashboard_data";
  const page = document.body.dataset.page;
  const content = document.getElementById("page-content");
  if (!content || !page) return;

  /* -------------------- Utilities -------------------- */
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtDate(value) {
    if (!value) return "—";
    const d = new Date(String(value).slice(0, 10) + "T00:00:00");
    if (isNaN(d.getTime())) return esc(value);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtMoney(value, currency) {
    const cur = currency || "INR";
    try {
      return new Intl.NumberFormat("en-IN", { style: "currency", currency: cur, minimumFractionDigits: 2 }).format(Number(value) || 0);
    } catch (e) {
      return (cur === "INR" ? "₹" : cur + " ") + (Number(value) || 0).toFixed(2);
    }
  }

  function badge(status) {
    const raw = status || "Unknown";
    const s = String(raw).toLowerCase().trim();
    let cls = "badge-neutral";
    if (["active", "paid", "delivered", "resolved", "completed", "submitted"].includes(s)) cls = "badge-success";
    else if (["expired", "cancelled", "canceled", "overdue", "rejected", "failed"].includes(s)) cls = "badge-danger";
    else if (["open", "pending", "unpaid", "partly paid", "partially paid", "to deliver", "to bill", "to deliver and bill", "in progress", "work in progress"].includes(s)) cls = "badge-warning";
    else if (["draft", "medium", "on hold"].includes(s)) cls = "badge-info";
    else if (["closed"].includes(s)) cls = "badge-neutral";
    // special case: "Closed" requests are resolved-ish but neutral; keep neutral
    if (s === "resolved") cls = "badge-success";
    return '<span class="badge ' + cls + '">' + esc(raw) + "</span>";
  }

  function emptyState(icon, title, message) {
    return '<div class="panel"><div class="empty-state">' +
      '<div class="empty-icon">' + icon + "</div>" +
      "<h3>" + esc(title) + "</h3>" +
      "<p>" + esc(message) + "</p>" +
      "</div></div>";
  }

  function errorState(message) {
    return '<div class="error-state">' +
      '<div class="error-icon">!</div>' +
      "<h3>Unable to load information</h3>" +
      "<p>" + esc(message || "Something went wrong. Please try again.") + "</p>" +
      '<button class="btn" id="retry-btn">Try again</button>' +
      "</div>";
  }

  function loadingState(label) {
    return '<div class="panel" aria-busy="true" aria-live="polite">' +
      '<div class="panel-body">' +
        '<div class="skeleton skeleton-line lg" style="width:220px;margin-bottom:18px;"></div>' +
        '<div class="skeleton skeleton-table-row"></div>' +
        '<div class="skeleton skeleton-table-row"></div>' +
        '<div class="skeleton skeleton-table-row"></div>' +
        '<div class="skeleton skeleton-table-row" style="width:70%;"></div>' +
        '<p class="muted" style="margin:14px 4px 0;font-size:13px;">' + esc(label || "Loading...") + "</p>" +
      "</div></div>";
  }

  function table(headers, rows, minWidth) {
    if (!rows || rows.length === 0) return null;
    const head = headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("");
    const body = rows.map(function (row) {
      return "<tr>" + row.map(function (cell) { return "<td>" + cell + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<div class="table-wrap"><table class="data-table" style="min-width:' + (minWidth || 720) + 'px">' +
      "<thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table></div>";
  }

  function statCard(icon, iconClass, label, value, note) {
    return '<div class="stat-card">' +
      '<div class="stat-top">' +
        '<div><p class="stat-label">' + esc(label) + '</p><div class="stat-value">' + esc(String(value)) + '</div>' +
        (note ? '<p class="stat-note">' + esc(note) + '</p>' : '') +
        '</div>' +
        '<div class="stat-icon ' + (iconClass || '') + '">' + icon + '</div>' +
      '</div></div>';
  }

  function setActiveNav() {
    const current = window.location.pathname.replace(/\/$/, "") || "/";
    document.querySelectorAll(".sidebar .nav-link[data-nav]").forEach(function (a) {
      const href = (a.getAttribute("href") || "").replace(/\/$/, "");
      a.classList.toggle("active", href === current);
    });
  }

  function setUserChip(customer) {
    const name = (customer && (customer.customer_name || customer.name)) || "Customer";
    const email = (customer && customer.email) || "";
    const initial = name.trim().charAt(0).toUpperCase() || "C";
    const avatar = document.getElementById("user-avatar");
    const nameEl = document.getElementById("user-name");
    const emailEl = document.getElementById("user-email");
    if (avatar) avatar.textContent = initial;
    if (nameEl) nameEl.textContent = name;
    if (emailEl) emailEl.textContent = email;
  }

  function clearUserChipLoading() {
    const avatar = document.getElementById("user-avatar");
    const nameEl = document.getElementById("user-name");
    const emailEl = document.getElementById("user-email");
    if (avatar) avatar.textContent = "C";
    if (nameEl) nameEl.textContent = "Customer";
    if (emailEl) emailEl.textContent = "";
  }

  /* -------------------- Renderers -------------------- */
  function renderOrders(data) {
    const orders = data.orders || [];
    const invoices = data.invoices || [];
    const currency = (invoices[0] && invoices[0].currency) || (orders[0] && orders[0].currency) || "INR";

    // Prefer real Sales Orders; if none exist, show invoices clearly labeled as invoice records.
    if (orders.length > 0) {
      const rows = orders.map(function (o) {
        const invLinks = (o.linked_invoices || []).map(function (inv) {
          const viewUrl = "/api/method/laptop.techzone_app.customer_dashboard.get_invoice_html?name=" + encodeURIComponent(inv);
          return '<a class="table-link" href="' + viewUrl + '" target="_blank" rel="noopener">' + esc(inv) + '</a>';
        }).join(", ");
        return [
          '<span class="td-primary">' + esc(o.name) + '</span>',
          '<span class="td-num">' + fmtDate(o.transaction_date) + '</span>',
          esc(o.items_summary || (o.item_count ? (o.item_count + " item(s)") : "—")),
          '<span class="td-num fw-600">' + fmtMoney(o.grand_total, o.currency || currency) + '</span>',
          badge(o.status || "Unknown"),
          badge(o.delivery_status || o.billing_status || "—"),
          invLinks || '<span class="td-muted">—</span>'
        ];
      });

      const totalValue = orders.reduce(function (s, o) { return s + (Number(o.grand_total) || 0); }, 0);
      const openOrders = orders.filter(function (o) {
        const st = String(o.status || "").toLowerCase();
        return st !== "completed" && st !== "closed" && st !== "cancelled";
      }).length;

      return '<div class="stats-grid three">' +
        statCard("▤", "blue", "Total Orders", orders.length, "Submitted sales orders") +
        statCard("◔", "amber", "Open Orders", openOrders, "Not completed or closed") +
        statCard("₹", "green", "Order Value", fmtMoney(totalValue, currency), "Total of listed orders") +
        '</div>' +
        '<div class="panel"><div class="panel-header"><div>' +
          '<h3 class="panel-title">Order history</h3>' +
          '<p class="panel-subtitle">Your submitted TechZone sales orders and their current status.</p>' +
        '</div></div>' +
        (table(["Order ID", "Order Date", "Products", "Order Total", "Order Status", "Fulfilment", "Invoice"], rows, 980) ||
          '<div class="empty-inline">No orders found.</div>') +
        '</div>';
    }

    // Fallback: no Sales Orders exposed — show invoices but label honestly
    if (invoices.length === 0) {
      return emptyState("▤", "No orders yet", "Your order history will appear here after your first purchase.");
    }

    const rows = invoices.map(function (inv) {
      const viewUrl = "/api/method/laptop.techzone_app.customer_dashboard.get_invoice_html?name=" + encodeURIComponent(inv.name);
      const invLink = '<a class="table-link" href="' + viewUrl + '" target="_blank" rel="noopener">' + esc(inv.name) + '</a>';
      return [
        invLink,
        '<span class="td-num">' + fmtDate(inv.posting_date) + '</span>',
        esc(inv.items_summary || "—"),
        '<span class="td-num fw-600">' + fmtMoney(inv.grand_total, inv.currency || currency) + '</span>',
        badge(inv.status || "Unknown"),
        badge((Number(inv.outstanding_amount) || 0) <= 0 ? "Paid" : "Unpaid")
      ];
    });

    return '<div class="notice info" style="margin-top:0;margin-bottom:20px;"><strong>Note:</strong> Sales Order records are not available for this account right now. Showing your submitted purchase invoices as your purchase history.</div>' +
      '<div class="stats-grid three">' +
        statCard("▧", "blue", "Purchase Records", invoices.length, "Submitted invoices") +
        statCard("₹", "green", "Total Value", fmtMoney(invoices.reduce(function(s,i){return s+(Number(i.grand_total)||0);},0), currency), "Grand total") +
        statCard("◔", "amber", "Outstanding", fmtMoney(invoices.reduce(function(s,i){return s+(Number(i.outstanding_amount)||0);},0), currency), "Amount due") +
      '</div>' +
      '<div class="panel"><div class="panel-header"><div>' +
        '<h3 class="panel-title">Purchase history (invoices)</h3>' +
        '<p class="panel-subtitle">Submitted invoices associated with your account.</p>' +
      '</div></div>' +
      (table(["Invoice / Ref", "Date", "Products", "Total", "Status", "Payment"], rows, 900) || '') +
      '</div>';
  }

  function renderLaptops(data) {
    const laptops = data.laptops || [];
    const active = laptops.filter(function (l) { return l.warranty_status === "Active"; }).length;
    const expired = laptops.filter(function (l) { return l.warranty_status === "Expired"; }).length;

    const stats = '<div class="stats-grid three">' +
      statCard("▣", "blue", "Total Laptops", laptops.length, "Registered to your account") +
      statCard("◈", "green", "Active Warranties", active, "Currently protected") +
      statCard("◌", "red", "Expired Warranties", expired, "Warranty period ended") +
      '</div>';

    if (laptops.length === 0) {
      return stats + emptyState("▣", "No laptops found", "Laptops purchased and registered to your account will appear here.");
    }

    const cards = laptops.map(function (l) {
      const name = l.item_name || l.item_code || "Laptop";
      const img = l.image ? '<img src="' + esc(l.image) + '" alt="' + esc(name) + '" loading="lazy">' : '<div class="laptop-placeholder">▣</div>';
      const inv = l.invoice_ref ? esc(l.invoice_ref) : "—";
      return '<article class="laptop-card">' +
        '<div class="laptop-card-media">' + img + '</div>' +
        '<div class="laptop-card-body">' +
          '<div class="laptop-card-top">' +
            '<div style="min-width:0;"><h3 class="laptop-name">' + esc(name) + '</h3>' +
            '<p class="laptop-code">' + esc(l.item_code || "—") + '</p></div>' +
            badge(l.warranty_status) +
          '</div>' +
          '<div class="laptop-meta">' +
            metaLine("Serial number", l.name) +
            metaLine("Purchase date", fmtDate(l.purchase_date)) +
            metaLine("Warranty expiry", fmtDate(l.warranty_expiry_date)) +
            metaLine("Delivery status", l.status || "—", true) +
            metaLine("Invoice reference", inv) +
          '</div>' +
        '</div></article>';
    }).join("");

    return stats +
      '<div class="section-header" style="margin-top:8px;"><div>' +
        '<h2 class="section-title">My devices</h2>' +
        '<p class="section-subtitle">All laptops registered to your TechZone account.</p>' +
      '</div></div>' +
      '<div class="laptop-grid">' + cards + '</div>';
  }

  function metaLine(label, value, asBadge) {
    const v = asBadge ? badge(value) : '<span class="v">' + esc(value || "—") + '</span>';
    return '<div class="meta-line"><span class="k">' + esc(label) + '</span>' + (asBadge ? v : v) + '</div>';
  }

  function renderWarranty(data) {
    const laptops = data.laptops || [];
    const active = laptops.filter(function (l) { return l.warranty_status === "Active"; });
    const expired = laptops.filter(function (l) { return l.warranty_status === "Expired"; });
    const unknown = laptops.filter(function (l) { return l.warranty_status !== "Active" && l.warranty_status !== "Expired"; });

    const stats = '<div class="stats-grid">' +
      statCard("◈", "blue", "Total Devices", laptops.length, "With warranty records") +
      statCard("✓", "green", "Active Warranties", active.length, "Covered right now") +
      statCard("!", "red", "Expired Warranties", expired.length, "Coverage ended") +
      statCard("?", "amber", "Not Available", unknown.length, "No expiry recorded") +
      '</div>';

    if (laptops.length === 0) {
      return stats + emptyState("◈", "No warranty records", "Warranty information for your registered devices will appear here.");
    }

    const rows = laptops.map(function (l) {
      const days = l.days_remaining;
      let remaining = "—";
      if (l.warranty_status === "Active" && days !== null && days !== undefined) {
        remaining = days + " day" + (days === 1 ? "" : "s") + " left";
      } else if (l.warranty_status === "Expired") {
        remaining = "Expired";
      }
      // progress bar (rough: based on purchase->expiry window)
      let bar = "";
      if (l.purchase_date && l.warranty_expiry_date && l.warranty_status === "Active") {
        const start = new Date(String(l.purchase_date).slice(0,10)).getTime();
        const end = new Date(String(l.warranty_expiry_date).slice(0,10)).getTime();
        const now = Date.now();
        if (end > start) {
          const pct = Math.max(0, Math.min(100, ((end - now) / (end - start)) * 100));
          const cls = pct < 15 ? "danger" : (pct < 35 ? "warning" : "");
          bar = '<div class="warranty-bar-wrap"><div class="warranty-bar-label"><span>Coverage remaining</span><span>' + esc(remaining) + '</span></div>' +
            '<div class="warranty-bar"><div class="warranty-bar-fill ' + cls + '" style="width:' + pct.toFixed(1) + '%"></div></div></div>';
        }
      } else if (l.warranty_status === "Expired") {
        bar = '<div class="warranty-bar-wrap"><div class="warranty-bar-label"><span>Coverage remaining</span><span>Expired</span></div>' +
          '<div class="warranty-bar"><div class="warranty-bar-fill danger" style="width:0%"></div></div></div>';
      }

      return [
        '<div><span class="td-primary">' + esc(l.item_name || l.item_code || "Laptop") + '</span>' +
          '<div class="td-muted">' + esc(l.item_code || "") + '</div></div>',
        '<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;">' + esc(l.name) + '</span>',
        '<span class="td-num">' + fmtDate(l.purchase_date) + '</span>',
        '<span class="td-num">' + fmtDate(l.warranty_expiry_date) + '</span>',
        esc(remaining),
        '<div>' + badge(l.warranty_status) + (bar ? '<div style="min-width:160px;margin-top:8px;">' + bar + '</div>' : '') + '</div>'
      ];
    });

    return stats +
      '<div class="panel"><div class="panel-header"><div>' +
        '<h3 class="panel-title">Warranty details</h3>' +
        '<p class="panel-subtitle">Track warranty coverage for each registered device. Dates and status are based on your device records.</p>' +
      '</div></div>' +
      (table(["Product", "Serial Number", "Purchase Date", "Expiry Date", "Remaining", "Status / Coverage"], rows, 980) || '') +
      '</div>' +
      '<div class="notice">Extended warranty information is shown when available in your device record. No extended warranty records were found for these devices.</div>';
  }

  function renderInvoices(data) {
    const invoices = data.invoices || [];
    const currency = (invoices[0] && invoices[0].currency) || "INR";
    const total = invoices.reduce(function (s, i) { return s + (Number(i.grand_total) || 0); }, 0);
    const outstanding = invoices.reduce(function (s, i) { return s + (Number(i.outstanding_amount) || 0); }, 0);
    const unpaid = invoices.filter(function (i) { return (Number(i.outstanding_amount) || 0) > 0; }).length;

    const stats = '<div class="stats-grid">' +
      statCard("▧", "blue", "Total Invoices", invoices.length, "Submitted invoices") +
      statCard("₹", "green", "Total Invoice Value", fmtMoney(total, currency), "Grand total billed") +
      statCard("◔", "amber", "Outstanding Amount", fmtMoney(outstanding, currency), unpaid + " invoice(s) with balance") +
      statCard("✓", "green", "Paid in Full", Math.max(invoices.length - unpaid, 0), "No outstanding balance") +
      '</div>';

    if (invoices.length === 0) {
      return stats + emptyState("▧", "No invoices found", "Your submitted invoices will appear here once purchases are billed.");
    }

    const rows = invoices.map(function (inv) {
      const name = esc(inv.name);
      const viewUrl = "/api/method/laptop.techzone_app.customer_dashboard.get_invoice_html?name=" + encodeURIComponent(inv.name);
      const pdfUrl = "/api/method/laptop.techzone_app.customer_dashboard.download_invoice_pdf?name=" + encodeURIComponent(inv.name);
      return [
        '<a class="table-link" href="' + viewUrl + '" target="_blank" rel="noopener" title="View invoice">' + name + '</a>',
        '<span class="td-num">' + fmtDate(inv.posting_date) + '</span>',
        esc(inv.items_summary || "—"),
        '<span class="td-num fw-600">' + fmtMoney(inv.grand_total, inv.currency || currency) + '</span>',
        '<span class="td-num">' + fmtMoney(inv.outstanding_amount, inv.currency || currency) + '</span>',
        badge(inv.status || "Unknown"),
        '<a class="table-link" href="' + viewUrl + '" target="_blank" rel="noopener">View</a>' +
          ' <span class="td-muted">|</span> ' +
          '<a class="table-link" href="' + pdfUrl + '" target="_blank" rel="noopener">PDF</a>'
      ];
    });

    return stats +
      '<div class="panel"><div class="panel-header"><div>' +
        '<h3 class="panel-title">Invoice history</h3>' +
        '<p class="panel-subtitle">Your submitted sales invoices and payment status. Links open the standard invoice view/PDF.</p>' +
      '</div></div>' +
      (table(["Invoice No.", "Posting Date", "Items", "Grand Total", "Outstanding", "Status", "Actions"], rows, 1000) || '') +
      '</div>';
  }

  function renderRequests(data) {
    const requests = data.requests || [];
    const open = requests.filter(function (r) {
      const s = String(r.status || "").toLowerCase();
      return s !== "closed" && s !== "resolved";
    }).length;

    const stats = '<div class="stats-grid three">' +
      statCard("⚙", "blue", "Total Requests", requests.length, "All time service requests") +
      statCard("◔", "amber", "Open Requests", open, "Awaiting resolution") +
      statCard("✓", "green", "Resolved / Closed", Math.max(requests.length - open, 0), "Completed requests") +
      '</div>';

    if (requests.length === 0) {
      return stats +
        '<div class="panel"><div class="empty-state">' +
          '<div class="empty-icon">⚙</div>' +
          '<h3>No service requests yet</h3>' +
          '<p>When you raise a support or service request, you can track its status here.</p>' +
          '<div style="margin-top:18px;"><a class="btn" href="mailto:support@techzone.local?subject=Service%20Request%20-%20TechZone">Contact Support</a></div>' +
        '</div></div>' +
        '<div class="notice">Need help with a device? Contact TechZone support and include your serial number for faster service.</div>';
    }

    const rows = requests.map(function (r) {
      return [
        '<span class="td-primary">' + esc(r.name) + '</span>',
        esc(r.subject || "—"),
        esc(r.serial_no || "—"),
        '<span class="td-num">' + fmtDate(r.opening_date) + '</span>',
        badge(r.priority || "Normal"),
        badge(r.status || "Unknown")
      ];
    });

    return stats +
      '<div class="panel"><div class="panel-header"><div>' +
        '<h3 class="panel-title">Service request history</h3>' +
        '<p class="panel-subtitle">Track the progress of your support and service requests.</p>' +
      '</div>' +
      '<div><a class="btn btn-outline" href="mailto:support@techzone.local?subject=Service%20Request%20-%20TechZone">Need help?</a></div>' +
      '</div>' +
      (table(["Request ID", "Subject", "Serial / Device", "Opening Date", "Priority", "Status"], rows, 900) || '') +
      '</div>' +
      '<div class="notice">For new service requests, contact TechZone support. Include your device serial number and a short description of the issue.</div>';
  }

  function renderProfile(data) {
    const c = data.customer || {};
    const name = c.customer_name || c.name || "Customer";
    const initial = name.trim().charAt(0).toUpperCase() || "C";
    const addr = c.address ? esc(c.address).replace(/\n/g, "<br>") : '<span class="muted">Not provided</span>';
    const phone = c.phone ? esc(c.phone) : '<span class="muted">Not provided</span>';
    const territory = c.territory ? esc(c.territory) : '<span class="muted">Not specified</span>';
    const group = c.customer_group ? esc(c.customer_group) : '<span class="muted">Not specified</span>';

    return '<div class="profile-hero">' +
        '<div class="avatar lg">' + esc(initial) + '</div>' +
        '<div class="profile-hero-info">' +
          '<h2>' + esc(name) + '</h2>' +
          '<p>' + esc(c.email || "") + '</p>' +
        '</div>' +
        '<div class="profile-badge">TechZone Customer</div>' +
      '</div>' +

      '<div class="info-grid">' +
        '<div class="info-card">' +
          '<h3><span class="ic">●</span> Account information</h3>' +
          infoRow("Customer name", esc(name)) +
          infoRow("Customer ID", esc(c.name || "—")) +
          infoRow("Account type", esc(c.customer_type || "Customer")) +
          infoRow("Customer group", group, true) +
        '</div>' +
        '<div class="info-card">' +
          '<h3><span class="ic">●</span> Contact details</h3>' +
          infoRow("Email address", esc(c.email || "—")) +
          infoRow("Phone number", phone, true) +
          infoRow("Territory", territory, true) +
          infoRow("Address", addr, true) +
        '</div>' +
      '</div>' +
      '<div class="notice">Your profile information is shown for your reference. If you need to update these details, please contact TechZone support.</div>';
  }

  function renderSettings(data) {
    const c = data.customer || {};
    const name = c.customer_name || c.name || "Customer";
    const addr = c.address ? esc(c.address).replace(/\n/g, "<br>") : '<span class="muted">Not provided</span>';
    const phone = c.phone ? esc(c.phone) : '<span class="muted">Not provided</span>';

    return '<div class="info-grid">' +
        '<div class="info-card">' +
          '<h3><span class="ic">⚙</span> Account information</h3>' +
          infoRow("Customer name", esc(name)) +
          infoRow("Customer ID", esc(c.name || "—")) +
          infoRow("Registered email", esc(c.email || "—")) +
        '</div>' +
        '<div class="info-card">' +
          '<h3><span class="ic">☎</span> Contact information</h3>' +
          infoRow("Phone number", phone, true) +
          infoRow("Address", addr, true) +
        '</div>' +
        '<div class="info-card">' +
          '<h3><span class="ic">◈</span> Account preferences</h3>' +
          infoRow("Language", '<span class="muted">Default (English)</span>', true) +
          infoRow("Communication", '<span class="muted">Email notifications (default)</span>', true) +
          '<div class="notice" style="margin-top:14px;">Preference controls are not available in this portal yet.</div>' +
        '</div>' +
        '<div class="info-card">' +
          '<h3><span class="ic">🔒</span> Security</h3>' +
          infoRow("Sign-in email", esc(c.email || "—")) +
          infoRow("Password", '<span class="muted">Managed via your Frappe account</span>', true) +
          '<div style="margin-top:16px;">' +
            '<a class="btn btn-outline" href="/update-password">Change password</a>' +
          '</div>' +
          '<div class="notice" style="margin-top:14px;">Password and security settings are handled securely by your account sign-in system.</div>' +
        '</div>' +
      '</div>' +
      '<div class="notice">Settings shown here are read-only unless a secure account action is available. This keeps your account information safe.</div>';
  }

  function infoRow(label, valueHtml, trustedHtml) {
    // valueHtml is trusted when we pass markup (we escape inputs before)
    return '<div class="info-row"><span class="info-label">' + esc(label) + '</span><span class="info-value">' + valueHtml + '</span></div>';
  }

  /* -------------------- Main -------------------- */
  async function loadPage() {
    setActiveNav();
    content.innerHTML = loadingState("Loading your information...");

    try {
      const res = await fetch(API_URL, {
        method: "GET",
        credentials: "same-origin",
        headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" }
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = "/login?redirect-to=" + encodeURIComponent(window.location.pathname);
        return;
      }
      if (!res.ok) {
        throw new Error("Server returned an error (" + res.status + "). Please try again.");
      }

      const result = await res.json();
      if (result.exc || !result.message) {
        let msg = "Unable to retrieve your account information.";
        if (result._server_messages) {
          try {
            const arr = JSON.parse(result._server_messages);
            if (arr && arr[0]) {
              const m = JSON.parse(arr[0]);
              msg = m.message || msg;
            }
          } catch (e) { /* ignore */ }
        }
        throw new Error(msg);
      }

      const data = result.message || {};
      setUserChip(data.customer || {});

      let html = "";
      switch (page) {
        case "orders":   html = renderOrders(data); break;
        case "laptops":  html = renderLaptops(data); break;
        case "warranty": html = renderWarranty(data); break;
        case "invoices": html = renderInvoices(data); break;
        case "requests": html = renderRequests(data); break;
        case "profile":  html = renderProfile(data); break;
        case "settings": html = renderSettings(data); break;
        default:
          html = emptyState("?", "Page not found", "The requested portal page could not be found.");
      }
      content.innerHTML = html;

      // wire retry buttons if any
      const retry = document.getElementById("retry-btn");
      if (retry) retry.addEventListener("click", loadPage);

    } catch (err) {
      console.error("TechZone Portal Error:", err);
      content.innerHTML = errorState(err && err.message ? err.message : "Unable to load information.");
      // Clear user chip loading state on error
      clearUserChipLoading();
      const retry = document.getElementById("retry-btn");
      if (retry) retry.addEventListener("click", loadPage);
    }
  }

  loadPage();
});
