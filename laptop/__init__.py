__version__ = "0.0.1"

# Import customer dashboard module to register whitelisted methods
import frappe
frappe.logger().info("Loading laptop app __init__.py")
import laptop.techzone_app.customer_dashboard  # noqa: F401
frappe.logger().info("Loaded laptop.techzone_app.customer_dashboard")
