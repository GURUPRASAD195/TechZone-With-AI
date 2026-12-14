import frappe


def get_context(context):
    context.no_cache = 1
    if frappe.session.user == "Guest":
        frappe.local.flags.redirect_location = "/login?redirect-to=/my-techzone/profile"
        raise frappe.Redirect
    context.title = "My Profile"
    context.show_sidebar = False
    context.no_breadcrumbs = True
    return context
