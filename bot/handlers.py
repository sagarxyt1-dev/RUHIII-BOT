"""Async Telegram handlers for FENIX PREMIUM STORE."""

from __future__ import annotations

import logging
import re
import time
from typing import Dict

from telegram import Update
from telegram.ext import ContextTypes

from config import BotConfig
from firebase_service import FirebaseStoreService
from keyboards import (
    admin_order_keyboard,
    back_home_keyboard,
    main_menu_keyboard,
    payment_method_keyboard,
    product_detail_keyboard,
    products_keyboard,
)
from payments import build_upi_uri, generate_qr_png

logger = logging.getLogger("fenix.handlers")

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DISPOSABLE_DOMAINS = {
    "mailinator.com",
    "tempmail.com",
    "guerrillamail.com",
    "10minutemail.com",
    "yopmail.com",
}


class RateLimiter:
    def __init__(self, cooldown_seconds: float) -> None:
        self.cooldown = cooldown_seconds
        self._last_seen: Dict[int, float] = {}

    def allow(self, user_id: int) -> bool:
        now = time.monotonic()
        last = self._last_seen.get(user_id, 0.0)
        if now - last < self.cooldown:
            return False
        self._last_seen[user_id] = now
        return True


def is_valid_email(raw: str) -> bool:
    email = raw.strip().lower()
    if len(email) < 5 or len(email) > 254 or not EMAIL_REGEX.match(email):
        return False
    domain = email.split("@", 1)[1]
    return domain not in DISPOSABLE_DOMAINS


def register_handlers(app, config: BotConfig, store: FirebaseStoreService) -> None:
    from telegram.ext import CallbackQueryHandler, CommandHandler, MessageHandler, filters

    limiter = RateLimiter(config.rate_limit_seconds)

    async def guard_user(update: Update) -> Dict | None:
        user = update.effective_user
        if not user:
            return None
        if not limiter.allow(user.id):
            return None
        customer = store.ensure_customer(
            telegram_id=user.id,
            display_name=user.full_name or user.first_name or "Customer",
            username=user.username or "",
        )
        if customer.get("blocked", False):
            reason = customer.get("blockReason") or "Contact support for assistance."
            if update.effective_message:
                await update.effective_message.reply_text(f"Account restricted: {reason}")
            return None
        return customer

    async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        customer = await guard_user(update)
        if not customer or not update.effective_message:
            return
        context.user_data.clear()
        settings = store.get_settings()
        text = (
            f"FENIX PREMIUM STORE\n"
            f"{settings.get('tagline', '')}\n\n"
            f"{settings.get('welcomeMessage', 'Welcome!')}\n\n"
            f"Customer ID: {customer['customerCode']}"
        )
        if settings.get("maintenanceMode"):
            text += f"\n\nMaintenance Notice: {settings.get('maintenanceMessage', 'Temporarily paused.')}"
        await update.effective_message.reply_text(text, reply_markup=main_menu_keyboard())

    async def handle_callback(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        query = update.callback_query
        if not query:
            return
        await query.answer()

        data = query.data or ""
        user = update.effective_user
        if not user:
            return

        # Admin inline action handlers
        if data.startswith("adm:"):
            if user.id != config.admin_chat_id:
                await query.answer("Unauthorized action.", show_alert=True)
                return
            _, new_status, order_id = data.split(":", 2)
            result = store.update_order_status_by_admin(order_id, new_status, user.id)
            if not result:
                await query.edit_message_text("Order not found or invalid status transition.")
                return
            if result.get("error") == "payment_not_verified":
                await query.answer(
                    "Verify payment first before marking completed.", show_alert=True
                )
                return
            await query.edit_message_text(
                f"Order {result['orderCode']} updated to {new_status.upper()}.\n"
                f"Customer: {result['customerName']} ({result['customerEmail']})\n"
                f"Amount: INR {int(float(result['amountInr'])):,}"
            )
            # Notify customer
            try:
                await context.bot.send_message(
                    chat_id=int(result["telegramId"]),
                    text=(
                        f"Order Update — {result['orderCode']}\n"
                        f"Product: {result['productName']}\n"
                        f"New Status: {new_status.upper()}\n"
                        + (
                            f"Voucher / Access Code: {result['deliveredCode']}"
                            if result.get("deliveredCode") and new_status == "completed"
                            else "Thank you for choosing FENIX PREMIUM STORE."
                        )
                    ),
                )
            except Exception as exc:
                logger.warning("Failed to notify customer: %s", exc)
            return

        customer = await guard_user(update)
        if not customer:
            return
        settings = store.get_settings()

        if data == "menu:home":
            context.user_data.clear()
            await query.edit_message_text(
                f"FENIX PREMIUM STORE\n\nCustomer ID: {customer['customerCode']}\n"
                "Select an option below:",
                reply_markup=main_menu_keyboard(),
            )
        elif data == "menu:products":
            products = store.list_available_products()
            if not products:
                await query.edit_message_text(
                    "No products are currently available. Please check back shortly.",
                    reply_markup=back_home_keyboard(),
                )
                return
            await query.edit_message_text(
                "Premium Products — select a plan to view details:",
                reply_markup=products_keyboard(products),
            )
        elif data.startswith("prod:"):
            pid = data.split(":", 1)[1]
            product = store.get_product(pid)
            if not product:
                await query.edit_message_text(
                    "Product not found.", reply_markup=back_home_keyboard()
                )
                return
            features = "\n".join(f"- {f}" for f in product.get("features", [])[:8])
            caption = (
                f"{product['name']}\n"
                f"Duration: {product['durationLabel']}\n"
                f"Price: INR {int(float(product['priceInr'])):,}\n\n"
                f"{product['description']}\n"
                + (f"\nIncluded:\n{features}" if features else "")
            )
            await query.edit_message_text(
                caption, reply_markup=product_detail_keyboard(product["id"])
            )
        elif data.startswith("gen:"):
            if settings.get("maintenanceMode"):
                await query.edit_message_text(
                    settings.get("maintenanceMessage", "Store is currently under maintenance."),
                    reply_markup=back_home_keyboard(),
                )
                return
            pid = data.split(":", 1)[1]
            product = store.get_product(pid)
            if not product or not product.get("available"):
                await query.edit_message_text(
                    "This product is currently unavailable.", reply_markup=back_home_keyboard()
                )
                return
            context.user_data["awaiting"] = "order_email"
            context.user_data["pending_product_id"] = pid
            await query.edit_message_text(
                f"Order Setup: {product['name']} (INR {int(float(product['priceInr'])):,})\n\n"
                "Please reply with your valid email address for subscription delivery."
            )
        elif data.startswith("pay:upi:"):
            order_id = data.split(":", 2)[2]
            order = store.get_order(order_id)
            if not order or not settings.get("upiId"):
                await query.edit_message_text(
                    "Payment details are not configured yet. Contact support.",
                    reply_markup=back_home_keyboard(),
                )
                return
            upi_uri = build_upi_uri(
                settings["upiId"],
                settings.get("upiPayeeName", "FENIX PREMIUM STORE"),
                order["amountInr"],
                order["orderCode"],
            )
            await query.edit_message_text(
                f"UPI Payment — Order {order['orderCode']}\n\n"
                f"UPI ID: {settings['upiId']}\n"
                f"Amount: INR {int(float(order['amountInr'])):,}\n"
                f"Payment Link: {upi_uri}\n\n"
                "After paying, click 'Submit Payment UTR' below. Orders are verified manually "
                "before activation.",
                reply_markup=payment_method_keyboard(
                    order_id,
                    bool(settings.get("upiEnabled", True)),
                    bool(settings.get("qrEnabled", True)),
                ),
            )
        elif data.startswith("pay:qr:"):
            order_id = data.split(":", 2)[2]
            order = store.get_order(order_id)
            if not order or not settings.get("upiId"):
                await query.edit_message_text(
                    "QR payments are not configured yet. Contact support.",
                    reply_markup=back_home_keyboard(),
                )
                return
            upi_uri = build_upi_uri(
                settings["upiId"],
                settings.get("upiPayeeName", "FENIX PREMIUM STORE"),
                order["amountInr"],
                order["orderCode"],
            )
            qr_buf = generate_qr_png(upi_uri)
            await context.bot.send_photo(
                chat_id=user.id,
                photo=qr_buf,
                caption=(
                    f"Scan to pay INR {int(float(order['amountInr'])):,}\n"
                    f"Order ID: {order['orderCode']}\n"
                    f"UPI ID: {settings['upiId']}\n\n"
                    "Tap 'Submit Payment UTR' once paid."
                ),
                reply_markup=payment_method_keyboard(
                    order_id,
                    bool(settings.get("upiEnabled", True)),
                    bool(settings.get("qrEnabled", True)),
                ),
            )
        elif data.startswith("utr:"):
            order_id = data.split(":", 1)[1]
            context.user_data["awaiting"] = "payment_utr"
            context.user_data["utr_order_id"] = order_id
            await context.bot.send_message(
                chat_id=user.id,
                text="Reply with your 12-digit UPI UTR / Transaction Reference ID for manual verification.",
            )
        elif data == "menu:orders":
            orders = store.list_customer_orders(user.id)
            if not orders:
                await query.edit_message_text(
                    "You have no orders yet. Browse Premium Products to place your first order.",
                    reply_markup=back_home_keyboard(),
                )
                return
            lines = ["My Orders:\n"]
            for o in orders:
                lines.append(
                    f"{o['orderCode']} — {o['productName']}\n"
                    f"INR {int(float(o['amountInr'])):,} | Status: {o['status'].upper()} | "
                    f"Payment: {o['paymentStatus'].replace('_', ' ').title()}"
                )
                if o.get("deliveredCode") and o.get("status") == "completed":
                    lines.append(f"Voucher Code: {o['deliveredCode']}")
                lines.append("")
            await query.edit_message_text(
                "\n".join(lines)[:4000], reply_markup=back_home_keyboard()
            )
        elif data == "menu:account":
            await query.edit_message_text(
                f"My Account\n\n"
                f"Customer ID: {customer['customerCode']}\n"
                f"Name: {customer['displayName']}\n"
                f"Email: {customer.get('email') or 'Not set'}\n"
                f"Total Orders: {customer.get('totalOrders', 0)}\n"
                f"Total Verified Spend: INR {int(float(customer.get('totalSpentInr', 0))):,}\n\n"
                "Send /setemail your@email.com anytime to update your delivery email.",
                reply_markup=back_home_keyboard(),
            )
        elif data == "menu:contact":
            context.user_data["awaiting"] = "support_message"
            await query.edit_message_text(
                f"Contact Admin ({settings.get('supportHandle', '@fenix_support')})\n\n"
                "Reply with your question or order ID and our team will respond directly here."
            )
        elif data == "menu:help":
            mins = settings.get("processingTimeMinutes", 10)
            await query.edit_message_text(
                "Help & Support\n\n"
                "1. Select a plan from Premium Products and tap Generate Order.\n"
                "2. Enter your verified email address.\n"
                "3. Pay via UPI ID or QR code and submit your UTR reference.\n"
                f"4. Orders are manually verified and processed within ~{mins} minutes.\n"
                "5. All vouchers are officially authorized subscription codes.\n\n"
                f"Direct Support: {settings.get('supportHandle', '@fenix_support')}",
                reply_markup=back_home_keyboard(),
            )

    async def handle_message(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        msg = update.effective_message
        user = update.effective_user
        if not msg or not msg.text or not user:
            return
        customer = await guard_user(update)
        if not customer:
            return
        awaiting = context.user_data.get("awaiting")
        settings = store.get_settings()

        if awaiting == "order_email":
            raw_email = msg.text.strip()
            if not is_valid_email(raw_email):
                await msg.reply_text("Invalid or disposable email address. Please enter a valid email.")
                return
            product_id = context.user_data.get("pending_product_id")
            product = store.get_product(product_id) if product_id else None
            if not product:
                context.user_data.clear()
                await msg.reply_text("Product is no longer available.", reply_markup=main_menu_keyboard())
                return

            mins = int(settings.get("processingTimeMinutes", 10))
            order = store.create_order(customer, product, raw_email, "upi", mins)
            context.user_data.clear()

            await msg.reply_text(
                f"Order Created — {order['orderCode']}\n\n"
                f"Product: {order['productName']} ({order['durationLabel']})\n"
                f"Amount: INR {int(float(order['amountInr'])):,}\n"
                f"Email: {order['customerEmail']}\n\n"
                f"Estimated Processing Time: {mins} minutes after payment verification.\n"
                "Choose a payment method below to continue:",
                reply_markup=payment_method_keyboard(
                    order["id"],
                    bool(settings.get("upiEnabled", True)),
                    bool(settings.get("qrEnabled", True)),
                ),
            )

            # Notify admin immediately
            if config.admin_chat_id:
                await context.bot.send_message(
                    chat_id=config.admin_chat_id,
                    text=(
                        f"New Order Alert — {order['orderCode']}\n\n"
                        f"Customer: {customer['displayName']} ({customer['customerCode']})\n"
                        f"Email: {order['customerEmail']}\n"
                        f"Product: {order['productName']}\n"
                        f"Amount: INR {int(float(order['amountInr'])):,}\n"
                        f"Payment: UNPAID (Awaiting customer UTR)"
                    ),
                    reply_markup=admin_order_keyboard(order["id"]),
                )
        elif awaiting == "payment_utr":
            utr = msg.text.strip()
            if len(utr) < 6 or len(utr) > 80:
                await msg.reply_text("Please enter a valid transaction reference ID (6-80 chars).")
                return
            order_id = context.user_data.get("utr_order_id", "")
            updated = store.submit_payment_reference(order_id, user.id, utr)
            context.user_data.clear()
            if not updated:
                await msg.reply_text("Unable to update this order.", reply_markup=main_menu_keyboard())
                return
            await msg.reply_text(
                f"UTR Submitted for {updated['orderCode']}.\n"
                "Status: Awaiting Manual Verification.\n"
                "You will be notified automatically once verified.",
                reply_markup=main_menu_keyboard(),
            )
            if config.admin_chat_id:
                await context.bot.send_message(
                    chat_id=config.admin_chat_id,
                    text=(
                        f"Payment Verification Required — {updated['orderCode']}\n"
                        f"UTR / Ref: {utr}\n"
                        f"Amount: INR {int(float(updated['amountInr'])):,}\n"
                        "Verify funds in your UPI app before approving."
                    ),
                    reply_markup=admin_order_keyboard(updated["id"]),
                )
        elif awaiting == "support_message":
            text = msg.text.strip()
            if len(text) < 5:
                await msg.reply_text("Please describe your request in at least 5 characters.")
                return
            ticket = store.create_support_ticket(customer, "Telegram Support Request", text)
            context.user_data.clear()
            await msg.reply_text(
                f"Support ticket {ticket['id']} created. Our admin team will reply shortly.",
                reply_markup=main_menu_keyboard(),
            )
            if config.admin_chat_id:
                await context.bot.send_message(
                    chat_id=config.admin_chat_id,
                    text=f"New Support Ticket ({ticket['id']})\nFrom: {customer['displayName']}\n\n{text}",
                )

    async def set_email(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        customer = await guard_user(update)
        if not customer or not update.effective_message:
            return
        if not context.args or not is_valid_email(context.args[0]):
            await update.effective_message.reply_text("Usage: /setemail you@example.com")
            return
        store.update_customer_email(update.effective_user.id, context.args[0])
        await update.effective_message.reply_text(
            f"Delivery email updated to {context.args[0].lower()}."
        )

    async def broadcast_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        user = update.effective_user
        if not user or user.id != config.admin_chat_id or not update.effective_message:
            return
        text = " ".join(context.args or []).strip()
        if len(text) < 4:
            await update.effective_message.reply_text("Usage: /broadcast Your announcement message")
            return
        sent = 0
        for cid in store.get_all_customer_telegram_ids():
            try:
                await context.bot.send_message(chat_id=cid, text=text)
                sent += 1
            except Exception:
                pass
        await update.effective_message.reply_text(f"Broadcast delivered to {sent} customers.")

    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("setemail", set_email))
    app.add_handler(CommandHandler("broadcast", broadcast_cmd))
    app.add_handler(CallbackQueryHandler(handle_callback))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_message))
