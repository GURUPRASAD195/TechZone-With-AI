# TechZone – Customer Portal

## 1. Overview

The TechZone Customer Portal is a web-based portal developed using the Frappe Framework for TechZone customers. It allows customers to access their personal information, purchased laptops, orders, invoices, warranty details and service requests through a centralized dashboard.

## 2. Files Created and Modified

1. **`laptop/techzone_app/customer_dashboard.py`** – Created backend functionality to retrieve customer-specific information, dashboard data, invoices, laptops, warranties and service requests.

2. **`laptop/techzone_app/store_api.py`** – Created backend APIs to support customer portal and store-related operations.

3. **`laptop/www/my-techzone/index.html`** – Created the main customer dashboard page.

4. **`laptop/www/my-techzone/invoices.html` and `invoices.py`** – Implemented customer invoice listing and invoice-related operations, including PDF downloads.

5. **`laptop/www/my-techzone/orders.html` and `orders.py`** – Created the customer orders page to display order information and status.

6. **`laptop/www/my-techzone/laptops.html` and `laptops.py`** – Implemented a page to display customer-owned laptops and their details.

7. **`laptop/www/my-techzone/warranty.html` and `warranty.py`** – Created warranty information and warranty status pages.

8. **`laptop/www/my-techzone/requests.html` and `requests.py`** – Implemented customer service request management.

9. **`laptop/www/my-techzone/profile.html` and `profile.py`** – Created customer profile viewing and management functionality.

10. **`laptop/www/my-techzone/settings.html` and `settings.py`** – Created customer portal settings page.

11. **`laptop/public/css/customer_dashboard.css`** – Created custom styling for the customer dashboard.

12. **`laptop/public/js/customer_dashboard.js`** – Implemented frontend dashboard interactions and dynamic functionality.

13. **`laptop/public/js/portal_pages.js`** – Implemented common JavaScript functionality for portal pages.

## 3. Customer Portal Pages

- My TechZone Dashboard
- My Orders
- My Laptops
- My Invoices
- Warranty
- Service Requests
- My Profile
- Settings

## 4. Backend Functionality

- Customer-specific data retrieval.
- Customer and logged-in user mapping.
- Invoice retrieval and PDF downloading.
- Order information retrieval.
- Laptop and Serial No information.
- Warranty information retrieval.
- Customer service request handling.
- Customer-specific access and permission validation.
