"""Inline keyboard builders for FENIX PREMIUM STORE Telegram Bot."""

from __future__ import annotations

from typing import Any, Dict, List
from telegram import InlineKeyboardButton, InlineKeyboardMarkup


def main_menu_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("Premium Products", callback_data="menu:products")],
            [
                InlineKeyboardButton("My Orders", callback_data="menu:orders"),
                InlineKeyboardButton("My Account", callback_data="menu:account"),
            ],
            [
                InlineKeyboardButton("Contact Admin", callback_data="menu:contact"),
                InlineKeyboardButton("Help & Support", callback_data="menu:help"),
            ],
        ]
    )


def products_keyboard(products: List[Dict[str, Any]]) -> InlineKeyboardMarkup:
    rows: List[List[InlineKeyboardButton]] = []
    for p in products:
        price = f"{int(float(p['priceInr'])):,}"
        label = f"{p['name']} — INR {price}"
        rows.append([InlineKeyboardButton(label, callback_data=f"prod:{p['id']}")])
    rows.append([InlineKeyboardButton("Back to Menu", callback_data="menu:home")])
    return InlineKeyboardMarkup(rows)


def product_detail_keyboard(product_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("Generate Order", callback_data=f"gen:{product_id}")],
            [InlineKeyboardButton("Back to Products", callback_data="menu:products")],
        ]
    )


def payment_method_keyboard(order_id: str, upi_enabled: bool, qr_enabled: bool) -> InlineKeyboardMarkup:
    rows: List[List[InlineKeyboardButton]] = []
    if upi_enabled:
        rows.append([InlineKeyboardButton("Pay via UPI ID", callback_data=f"pay:upi:{order_id}")])
    if qr_enabled:
        rows.append([InlineKeyboardButton("Show Payment QR Code", callback_data=f"pay:qr:{order_id}")])
    rows.append([InlineKeyboardButton("Submit Payment UTR", callback_data=f"utr:{order_id}")])
    rows.append([InlineKeyboardButton("My Orders", callback_data="menu:orders")])
    return InlineKeyboardMarkup(rows)


def admin_order_keyboard(order_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton("Approve Payment", callback_data=f"adm:approved:{order_id}"),
                InlineKeyboardButton("Reject", callback_data=f"adm:rejected:{order_id}"),
            ],
            [InlineKeyboardButton("Mark Completed", callback_data=f"adm:completed:{order_id}")],
        ]
    )


def back_home_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("Back to Menu", callback_data="menu:home")]])
