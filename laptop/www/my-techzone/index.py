
import frappe


def get_context(context):

    # Prevent caching customer-specific information
    context.no_cache = 1

    # Check login
    if frappe.session.user == "Guest":

        frappe.local.flags.redirect_location = (
            "/login?redirect-to=/my-techzone"
        )

        raise frappe.Redirect

    # Set page information
    context.title = "My TechZone"

    context.show_sidebar = False

    context.no_breadcrumbs = True

    return context
