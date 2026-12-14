import frappe
from frappe.utils import getdate, today, flt, date_diff


def register_whitelist():
    """Register whitelisted methods for this module.
    Called on every request to ensure whitelist is populated."""
    import frappe
    frappe.logger().warning("DEBUG register_whitelist: called")
    from laptop.techzone_app import customer_dashboard as cd
    
    # Ensure our methods are in the whitelist
    frappe.whitelisted.add(cd.get_invoice_html)
    frappe.whitelisted.add(cd.download_invoice_pdf)
    frappe.logger().warning(f"DEBUG register_whitelist: whitelisted size = {len(frappe.whitelisted)}")
    # Not adding to guest_methods since allow_guest=False


def get_customer_for_user():
    """Find Customer linked to logged-in user."""
    frappe.logger().warning(f"DEBUG get_customer_for_user: session.user = {frappe.session.user}")

    email = frappe.session.user

    if email == "Guest":
        frappe.logger().warning("DEBUG get_customer_for_user: User is Guest, throwing PermissionError")
        frappe.throw("Please login to access your dashboard.", frappe.PermissionError)

    customer = frappe.db.get_value(
        "Customer",
        {"email_id": email},
        "name"
    )

    if customer:
        frappe.logger().warning(f"DEBUG get_customer_for_user: Found customer by email_id: {customer}")
        return customer

    contacts = frappe.get_all(
        "Contact Email",
        filters={"email_id": email},
        pluck="parent"
    )

    for contact in contacts:
        customer_links = frappe.get_all(
            "Dynamic Link",
            filters={
                "parent": contact,
                "parenttype": "Contact",
                "link_doctype": "Customer"
            },
            pluck="link_name"
        )
        if customer_links:
            frappe.logger().warning(f"DEBUG get_customer_for_user: Found customer via contact: {customer_links[0]}")
            return customer_links[0]

    frappe.logger().warning("DEBUG get_customer_for_user: No customer found")
    return None


def _safe_fields(meta, candidates):
    return [f for f in candidates if meta.has_field(f)]


def get_customer_profile(customer):
    """Return customer profile info safe for the portal."""
    fields = ["name", "customer_name", "email_id", "mobile_no", "customer_primary_address", "primary_address", "customer_type", "territory", "customer_group", "image"]
    meta = frappe.get_meta("Customer")
    fields = [f for f in fields if meta.has_field(f) or f == "name"]
    doc = frappe.db.get_value("Customer", customer, fields, as_dict=True) or {}
    # contact phone fallback
    phone = doc.get("mobile_no")
    if not phone:
        contact = frappe.db.get_value("Dynamic Link",
            {"link_doctype": "Customer", "link_name": customer, "parenttype": "Contact"},
            "parent")
        if contact:
            phone = frappe.db.get_value("Contact", contact, "mobile_no") or frappe.db.get_value("Contact", contact, "phone")
    address = doc.get("primary_address")
    if not address and doc.get("customer_primary_address"):
        address = frappe.db.get_value("Address", doc.get("customer_primary_address"), "address_display") or frappe.db.get_value("Address", doc.get("customer_primary_address"), "address_line1")
    return {
        "name": doc.get("name"),
        "customer_name": doc.get("customer_name") or doc.get("name"),
        "email": doc.get("email_id") or frappe.session.user,
        "phone": phone or "",
        "address": address or "",
        "customer_type": doc.get("customer_type") or "",
        "territory": doc.get("territory") or "",
        "customer_group": doc.get("customer_group") or "",
        "image": doc.get("image") or "",
    }


def get_customer_laptops(customer):
    """Get customer's registered serial numbers."""

    if not frappe.db.exists("DocType", "Serial No"):
        return []

    meta = frappe.get_meta("Serial No")
    if not meta.has_field("customer"):
        return []

    fields = ["name"]
    optional_fields = ["item_code", "warranty_expiry_date", "status", "item_name", "posting_date", "reference_doctype", "reference_name"]
    for field in optional_fields:
        if meta.has_field(field):
            fields.append(field)

    laptops = frappe.get_all(
        "Serial No",
        filters={"customer": customer},
        fields=fields,
        order_by="creation desc",
        limit_page_length=100,
    )

    # resolve item images/names in bulk
    item_codes = list({l.get("item_code") for l in laptops if l.get("item_code")})
    item_map = {}
    if item_codes and frappe.db.exists("DocType", "Item"):
        item_meta = frappe.get_meta("Item")
        item_fields = ["name", "item_name"]
        if item_meta.has_field("image"):
            item_fields.append("image")
        for it in frappe.get_all("Item", filters={"name": ["in", item_codes]}, fields=item_fields):
            item_map[it["name"]] = it

    for laptop in laptops:
        expiry = laptop.get("warranty_expiry_date")
        if expiry:
            days_left = date_diff(getdate(expiry), getdate(today()))
            laptop["warranty_status"] = "Active" if days_left >= 0 else "Expired"
            laptop["days_remaining"] = max(days_left, 0)
        else:
            laptop["warranty_status"] = "Not Available"
            laptop["days_remaining"] = None

        # Use posting_date as purchase_date fallback
        laptop["purchase_date"] = laptop.get("posting_date") or ""

        item = item_map.get(laptop.get("item_code"), {})
        laptop["item_name"] = laptop.get("item_name") or item.get("item_name") or laptop.get("item_code") or "Laptop"
        laptop["image"] = item.get("image") or ""
        # Use reference_name as invoice_ref if it's a Sales Invoice or Delivery Note
        ref_doctype = laptop.get("reference_doctype")
        ref_name = laptop.get("reference_name")
        if ref_name and ref_doctype in ("Sales Invoice", "Delivery Note", "Purchase Receipt"):
            laptop["invoice_ref"] = ref_name
        else:
            laptop["invoice_ref"] = ""

    return laptops


def get_customer_invoices(customer):
    """Get submitted sales invoices."""

    invoices = frappe.get_all(
        "Sales Invoice",
        filters={
            "customer": customer,
            "docstatus": 1
        },
        fields=[
            "name",
            "posting_date",
            "grand_total",
            "outstanding_amount",
            "status",
            "currency"
        ],
        order_by="posting_date desc",
        limit_page_length=50
    )
    # attach item summary (first few items) per invoice
    if invoices:
        names = [i["name"] for i in invoices]
        items = frappe.get_all(
            "Sales Invoice Item",
            filters={"parent": ["in", names]},
            fields=["parent", "item_name", "item_code", "qty", "serial_no"],
            order_by="idx asc",
            limit_page_length=500,
        )
        by_parent = {}
        for it in items:
            by_parent.setdefault(it["parent"], []).append(it)
        for inv in invoices:
            inv_items = by_parent.get(inv["name"], [])
            names_list = []
            for it in inv_items:
                label = it.get("item_name") or it.get("item_code")
                if label and label not in names_list:
                    names_list.append(label)
            inv["items_summary"] = ", ".join(names_list[:3])
            if len(names_list) > 3:
                inv["items_summary"] += f" +{len(names_list)-3} more"
            # serials for laptop linkage
            serials = []
            for it in inv_items:
                if it.get("serial_no"):
                    for s in str(it["serial_no"]).replace("\n", ",").split(","):
                        s = s.strip()
                        if s:
                            serials.append(s)
            inv["serial_nos"] = serials[:10]
    return invoices


def get_customer_orders(customer):
    """Get submitted sales orders for the customer."""
    if not frappe.db.exists("DocType", "Sales Order"):
        return []
    meta = frappe.get_meta("Sales Order")
    fields = ["name", "transaction_date", "grand_total", "status", "delivery_status", "billing_status", "currency"]
    fields = [f for f in fields if meta.has_field(f) or f == "name"]
    if "name" not in fields:
        fields.insert(0, "name")
    orders = frappe.get_all(
        "Sales Order",
        filters={"customer": customer, "docstatus": 1},
        fields=fields,
        order_by="transaction_date desc",
        limit_page_length=50,
    )
    if not orders:
        return []
    names = [o["name"] for o in orders]
    # items
    item_rows = frappe.get_all(
        "Sales Order Item",
        filters={"parent": ["in", names]},
        fields=["parent", "item_name", "item_code", "qty"],
        order_by="idx asc",
        limit_page_length=500,
    )
    by_parent = {}
    for it in item_rows:
        by_parent.setdefault(it["parent"], []).append(it)
    # related invoices via Sales Invoice Item.sales_order
    inv_map = {}
    if frappe.db.exists("DocType", "Sales Invoice Item"):
        si_rows = frappe.get_all(
            "Sales Invoice Item",
            filters={"sales_order": ["in", names], "docstatus": 1},
            fields=["parent", "sales_order"],
            limit_page_length=500,
        )
        for r in si_rows:
            inv_map.setdefault(r["sales_order"], set()).add(r["parent"])
    for o in orders:
        its = by_parent.get(o["name"], [])
        names_list = []
        for it in its:
            label = it.get("item_name") or it.get("item_code")
            if label and label not in names_list:
                names_list.append(label)
        o["items_summary"] = ", ".join(names_list[:3])
        if len(names_list) > 3:
            o["items_summary"] += f" +{len(names_list)-3} more"
        o["item_count"] = len(its)
        o["linked_invoices"] = sorted(list(inv_map.get(o["name"], [])))[:5]
        # normalize date key
        if not o.get("transaction_date") and o.get("order_date"):
            o["transaction_date"] = o.get("order_date")
    return orders


def get_service_requests(customer):
    """Get customer's service requests."""

    if not frappe.db.exists("DocType", "Issue"):
        return []

    meta = frappe.get_meta("Issue")

    filters = {}
    if meta.has_field("customer"):
        filters["customer"] = customer
    elif meta.has_field("raised_by"):
        email = frappe.db.get_value("Customer", customer, "email_id")
        filters["raised_by"] = email or frappe.session.user
    else:
        return []

    fields = ["name"]
    for field in ["subject", "status", "priority", "opening_date", "description", "modified"]:
        if meta.has_field(field):
            fields.append(field)
    # serial / device field if present
    serial_field = None
    for cand in ["serial_no", "custom_serial_no", "serial_number"]:
        if meta.has_field(cand):
            serial_field = cand
            fields.append(cand)
            break

    requests = frappe.get_all(
        "Issue",
        filters=filters,
        fields=fields,
        order_by="creation desc",
        limit_page_length=50
    )
    for r in requests:
        r["serial_no"] = r.get(serial_field) if serial_field else ""
    return requests


@frappe.whitelist()
def get_dashboard_data():
    customer = get_customer_for_user()

    if not customer:
        frappe.throw("No Customer account is linked to your login email.", frappe.PermissionError)

    profile = get_customer_profile(customer)
    laptops = get_customer_laptops(customer)
    invoices = get_customer_invoices(customer)
    requests = get_service_requests(customer)
    orders = get_customer_orders(customer)

    active_warranties = sum(1 for l in laptops if l.get("warranty_status") == "Active")
    expired_warranties = sum(1 for l in laptops if l.get("warranty_status") == "Expired")
    open_requests = sum(1 for r in requests if r.get("status") not in ["Closed", "Resolved"])
    total_purchase_value = sum(flt(i.get("grand_total")) for i in invoices)
    total_outstanding = sum(flt(i.get("outstanding_amount")) for i in invoices)

    return {
        "customer": profile,
        "summary": {
            "total_purchases": len(invoices),
            "total_orders": len(orders),
            "active_warranties": active_warranties,
            "expired_warranties": expired_warranties,
            "open_requests": open_requests,
            "total_purchase_value": total_purchase_value,
            "total_outstanding": total_outstanding,
        },
        "laptops": laptops,
        "invoices": invoices,
        "orders": orders,
        "requests": requests,
    }


@frappe.whitelist(allow_guest=False)
def get_invoice_html(name):
    """Render invoice HTML for customer portal viewing.
    Verifies customer owns the invoice before rendering."""
    customer = get_customer_for_user()
    if not customer:
        frappe.throw("Please login to access your invoices.", frappe.PermissionError)

    invoice_name = name
    # Verify invoice exists, is submitted, and belongs to this customer
    invoice = frappe.db.get_value(
        "Sales Invoice",
        invoice_name,
        ["name", "customer", "docstatus", "status"],
        as_dict=True
    )

    if not invoice:
        frappe.throw("Invoice not found.", frappe.DoesNotExistError)

    if invoice.customer != customer:
        frappe.throw("You do not have permission to view this invoice.", frappe.PermissionError)

    if invoice.docstatus != 1:
        frappe.throw("Invoice is not submitted.", frappe.PermissionError)

    # Render using standard print format, bypassing permission check
    frappe.flags.ignore_print_permissions = True
    try:
        html = frappe.get_print(
            "Sales Invoice",
            invoice_name,
            "Standard",
            no_letterhead=0,
            as_pdf=False
        )
    finally:
        frappe.flags.ignore_print_permissions = False

    if not html:
        frappe.throw("Failed to render invoice.", frappe.ValidationError)

    return html


@frappe.whitelist(allow_guest=False)
def download_invoice_pdf(name):
    """Download invoice PDF for customer portal.
    Verifies customer owns the invoice before generating PDF."""
    customer = get_customer_for_user()
    if not customer:
        frappe.throw("Please login to download your invoices.", frappe.PermissionError)

    invoice_name = name
    # Verify invoice exists, is submitted, and belongs to this customer
    invoice = frappe.db.get_value(
        "Sales Invoice",
        invoice_name,
        ["name", "customer", "docstatus", "status"],
        as_dict=True
    )

    if not invoice:
        frappe.throw("Invoice not found.", frappe.DoesNotExistError)

    if invoice.customer != customer:
        frappe.throw("You do not have permission to download this invoice.", frappe.PermissionError)

    if invoice.docstatus != 1:
        frappe.throw("Invoice is not submitted.", frappe.PermissionError)

    # Generate PDF using standard print format
    frappe.flags.ignore_print_permissions = True
    try:
        pdf_file = frappe.get_print(
            "Sales Invoice",
            invoice_name,
            "Standard",
            no_letterhead=0,
            as_pdf=True
        )
    finally:
        frappe.flags.ignore_print_permissions = False

    if not pdf_file:
        frappe.throw("Failed to generate PDF.", frappe.ValidationError)

    # Set response for PDF download
    safe_name = invoice_name.replace(" ", "-").replace("/", "-")
    frappe.local.response.filename = f"{safe_name}.pdf"
    frappe.local.response.filecontent = pdf_file
    frappe.local.response.type = "pdf"

