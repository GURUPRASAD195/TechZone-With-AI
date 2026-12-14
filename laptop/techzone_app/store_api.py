
import frappe
from frappe import _


# ==========================================
# 1. GET ALL LAPTOP PRODUCTS
# ==========================================

@frappe.whitelist()
def get_products(search=None, item_group=None, price_list="Standard Selling"):

    filters = {
        "disabled": 0,
        "is_sales_item": 1
    }

    if search:
        filters["item_name"] = ["like", f"%{search}%"]

    if item_group:
        filters["item_group"] = item_group

    items = frappe.get_all(
        "Item",
        filters=filters,
        fields=[
            "name",
            "item_name",
            "description",
            "image",
            "item_group",
            "brand",
            "stock_uom"
        ],
        limit_page_length=100
    )

    prices = frappe.get_all(
        "Item Price",
        filters={
            "price_list": price_list,
            "selling": 1
        },
        fields=[
            "item_code",
            "price_list_rate"
        ]
    )

    price_map = {
        p.item_code: p.price_list_rate
        for p in prices
    }

    for item in items:
        item["price"] = price_map.get(item.name, 0)

    return items


# ==========================================
# 2. GET SINGLE PRODUCT DETAILS
# ==========================================

@frappe.whitelist()
def get_product_details(item_code):

    if not item_code:
        frappe.throw(_("Item Code is required"))

    item = frappe.get_doc("Item", item_code)

    if item.disabled or not item.is_sales_item:
        frappe.throw(_("This product is unavailable"))

    prices = frappe.get_all(
        "Item Price",
        filters={
            "item_code": item_code,
            "price_list": "Standard Selling",
            "selling": 1
        },
        fields=[
            "price_list_rate"
        ],
        limit_page_length=1
    )

    return {
        "name": item.name,
        "item_name": item.item_name,
        "description": item.description,
        "image": item.image,
        "brand": item.brand,
        "item_group": item.item_group,
        "price": prices[0].price_list_rate if prices else 0
    }


# ==========================================
# 3. GET ALL BRANDS
# ==========================================

@frappe.whitelist()
def get_brands():

    return frappe.get_all(
        "Brand",
        fields=["name"],
        order_by="name asc"
    )


# ==========================================
# 4. GET ALL ITEM GROUPS
# ==========================================

@frappe.whitelist()
def get_item_groups():

    return frappe.get_all(
        "Item Group",
        filters={
            "is_group": 0
        },
        fields=[
            "name"
        ],
        order_by="name asc"
    )
