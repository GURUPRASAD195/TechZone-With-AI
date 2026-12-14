/**
 * TechZone Customer Portal - Overview Dashboard
 */
document.addEventListener("DOMContentLoaded", function () {
  "use strict";

  const API_URL = "/api/method/laptop.techzone_app.customer_dashboard.get_dashboard_data";
  if (!document.getElementById("customer-name")) return; // only run on overview page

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
      return "₹" + (Number(value) || 0).toFixed(2);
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
    if (s === "resolved") cls = "badge-success";
    return '<span class="badge ' + cls + '">' + esc(raw) + "</span>";
  }
  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }
  function setHTML(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }
  function emptyRow(colspan, message) {
    return '<tr><td colspan="' + colspan + '" class="empty-inline">' + esc(message) + "</td></tr>";
  }

  function renderCustomer(customer) {
    const name = (customer && (customer.customer_name || customer.name)) || "Customer";
    const email = (customer && customer.email) || "";
    setText("customer-name", name);
    setText("customer-email", email);
    setText("welcome-name", name);
    const avatar = document.getElementById("profile-avatar");
    if (avatar) avatar.textContent = name.trim().charAt(0).toUpperCase() || "C";
  }

  function clearCustomerLoading() {
    // Clear loading state for customer profile
    setText("customer-name", "Customer");
    setText("customer-email", "");
    setText("welcome-name", "Customer");
    const avatar = document.getElementById("profile-avatar");
    if (avatar) avatar.textContent = "C";
  }

  function renderSummary(summary, invoices) {
    const s = summary || {};
    setText("total-purchases", String(s.total_purchases || 0));
    setText("active-warranties", String(s.active_warranties || 0));
    setText("expired-warranties", String(s.expired_warranties || 0));
    setText("open-requests", String(s.open_requests || 0));
    const currency = (invoices && invoices[0] && invoices[0].currency) || "INR";
    setText("purchase-value", fmtMoney(s.total_purchase_value || 0, currency));
  }

  function renderLaptops(laptops) {
    const list = (laptops || []).slice(0, 5);
    if (!list.length) {
      setHTML("laptop-table", emptyRow(5, "No laptops registered to your account yet."));
      return;
    }
    setHTML("laptop-table", list.map(function (l) {
      const name = l.item_name || l.item_code || "Laptop";
      return "<tr>" +
        '<td><span class="td-primary">' + esc(name) + '</span><div class="td-muted">' + esc(l.item_code || "") + "</div></td>" +
        '<td><span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;">' + esc(l.name) + "</span></td>" +
        '<td class="td-num">' + fmtDate(l.purchase_date) + "</td>" +
        '<td class="td-num">' + fmtDate(l.warranty_expiry_date) + "</td>" +
        "<td>" + badge(l.warranty_status || "Not Available") + "</td>" +
      "</tr>";
    }).join(""));
  }

  function renderWarranties(laptops) {
    const list = (laptops || []).slice(0, 4);
    if (!list.length) {
      setHTML("warranty-list", '<div class="panel"><div class="empty-inline">No warranty information available.</div></div>');
      return;
    }
    setHTML("warranty-list", list.map(function (l) {
      const name = l.item_name || l.item_code || "Laptop";
      const days = l.days_remaining;
      let remaining = "—";
      if (l.warranty_status === "Active" && days !== null && days !== undefined) remaining = days + " day" + (days === 1 ? "" : "s") + " left";
      else if (l.warranty_status === "Expired") remaining = "Expired";
      return '<div class="warranty-card">' +
        '<div class="warranty-card-head">' +
          '<div><h3>' + esc(name) + '</h3><div class="serial">' + esc(l.name) + '</div></div>' +
          badge(l.warranty_status) +
        '</div>' +
        '<div class="row"><span class="k">Purchase date</span><span class="v">' + fmtDate(l.purchase_date) + '</span></div>' +
        '<div class="row"><span class="k">Warranty expiry</span><span class="v">' + fmtDate(l.warranty_expiry_date) + '</span></div>' +
        '<div class="row"><span class="k">Remaining</span><span class="v">' + esc(remaining) + '</span></div>' +
      '</div>';
    }).join(""));
  }

  function renderInvoices(invoices) {
    const list = (invoices || []).slice(0, 5);
    if (!list.length) {
      setHTML("invoice-table", emptyRow(5, "No invoices found."));
      return;
    }
    const currency = (list[0] && list[0].currency) || "INR";
    setHTML("invoice-table", list.map(function (inv) {
      // Use custom endpoint for viewing invoice
      const url = "/api/method/laptop.techzone_app.customer_dashboard.get_invoice_html?name=" + encodeURIComponent(inv.name);
      return "<tr>" +
        '<td><a class="table-link" href="' + url + '" target="_blank" rel="noopener">' + esc(inv.name) + "</a></td>" +
        '<td class="td-num">' + fmtDate(inv.posting_date) + "</td>" +
        '<td class="td-num fw-600">' + fmtMoney(inv.grand_total, inv.currency || currency) + "</td>" +
        '<td class="td-num">' + fmtMoney(inv.outstanding_amount, inv.currency || currency) + "</td>" +
        "<td>" + badge(inv.status || "Unknown") + "</td>" +
      "</tr>";
    }).join(""));
  }

  function renderRequests(requests) {
    const list = (requests || []).slice(0, 5);
    if (!list.length) {
      setHTML("request-table", emptyRow(5, "No service requests found."));
      return;
    }
    setHTML("request-table", list.map(function (r) {
      return "<tr>" +
        '<td><span class="td-primary">' + esc(r.name) + "</span></td>" +
        "<td>" + esc(r.subject || "—") + "</td>" +
        '<td class="td-num">' + fmtDate(r.opening_date) + "</td>" +
        "<td>" + badge(r.priority || "Normal") + "</td>" +
        "<td>" + badge(r.status || "Unknown") + "</td>" +
      "</tr>";
    }).join(""));
  }

  function renderError(message) {
    const msg = esc(message || "Unable to load dashboard data.");
    const row = function (cols) { return '<tr><td colspan="' + cols + '" class="empty-inline" style="color:#b91c1c;">' + msg + ' <button class="btn btn-outline" style="margin-left:10px;padding:6px 12px;" onclick="loadDashboard()">Retry</button></td></tr>'; };
    setHTML("invoice-table", row(5));
    setHTML("laptop-table", row(5));
    setHTML("request-table", row(5));
    setHTML("warranty-list", '<div class="panel"><div class="empty-inline" style="color:#b91c1c;">' + msg + ' <button class="btn btn-outline" style="margin-left:10px;padding:6px 12px;" onclick="loadDashboard()">Retry</button></div></div>');
    // Clear customer loading state on error
    clearCustomerLoading();
  }

  // Make loadDashboard globally accessible for retry button
  window.loadDashboard = async function loadDashboard() {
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
      if (!res.ok) throw new Error("Server returned an error (" + res.status + ").");
      const result = await res.json();
      if (result.exc || !result.message) {
        let msg = "Unable to retrieve dashboard data.";
        if (result._server_messages) {
          try { const arr = JSON.parse(result._server_messages); const m = JSON.parse(arr[0]); msg = m.message || msg; } catch (e) {}
        }
        throw new Error(msg);
      }
      const data = result.message || {};
      renderCustomer(data.customer || {});
      renderSummary(data.summary || {}, data.invoices || []);
      renderLaptops(data.laptops || []);
      renderWarranties(data.laptops || []);
      renderInvoices(data.invoices || []);
      renderRequests(data.requests || []);
    } catch (err) {
      console.error("TechZone Dashboard Error:", err);
      renderError(err && err.message ? err.message : "Unable to load dashboard data.");
    }
  };

  window.loadDashboard();
});
