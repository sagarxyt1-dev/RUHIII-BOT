"""Firebase Firestore & real-time listener service for FENIX PREMIUM STORE Bot.

Connects to the exact same Firestore database used by the web Admin Dashboard.
"""

from __future__ import annotations

import logging
import random
import string
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1 import Client
from google.cloud.firestore_v1.base_query import FieldFilter

from config import BotConfig

logger = logging.getLogger("fenix.firebase")


def _generate_id(prefix: str, length: int = 10) -> str:
    chars = string.ascii_lowercase + string.digits
    return f"{prefix}_{''.join(random.choices(chars, k=length))}"


def _generate_order_code() -> str:
    year = datetime.now(timezone.utc).year
    digits = "".join(random.choices(string.digits, k=4))
    suffix = "".join(random.choices(string.ascii_uppercase, k=2))
    return f"FNX-{year}-{digits}{suffix}"


def _generate_customer_code(telegram_id: int) -> str:
    tail = str(abs(telegram_id))[-6:].zfill(6)
    return f"FNX-{tail}"


class FirebaseStoreService:
    """Thread-safe wrapper around Firestore matching the Admin Dashboard schema."""

    def __init__(self, config: BotConfig) -> None:
        self.config = config
        if not firebase_admin._apps:
            if config.firebase_credentials_path:
                cred = credentials.Certificate(config.firebase_credentials_path)
                firebase_admin.initialize_app(
                    cred,
                    {
                        "projectId": config.firebase_project_id,
                        "storageBucket": config.firebase_storage_bucket,
                    },
                )
            else:
                # Uses Application Default Credentials (Cloud Run / GCE / GOOGLE_APPLICATION_CREDENTIALS)
                firebase_admin.initialize_app(
                    options={
                        "projectId": config.firebase_project_id,
                        "storageBucket": config.firebase_storage_bucket,
                    }
                )

        # Explicitly bind to the named Firestore database used by the dashboard
        self.db: Client = firestore.client(database_id=config.firestore_database_id)
        self._watchers: list[Any] = []

    # ---------------------------------------------------------
    # Settings
    # ---------------------------------------------------------
    def get_settings(self) -> Dict[str, Any]:
        doc = self.db.collection("settings").document("store").get()
        if doc.exists:
            return doc.to_dict() or {}
        return {
            "storeName": "FENIX PREMIUM STORE",
            "tagline": "Instant Authorized Digital Subscriptions",
            "welcomeMessage": (
                "Welcome to FENIX PREMIUM STORE.\n"
                "Choose a category below to browse verified subscriptions, "
                "track orders, or reach support."
            ),
            "processingTimeMinutes": self.config.default_processing_minutes,
            "maintenanceMode": False,
            "maintenanceMessage": "Store maintenance is currently in progress. Please check back shortly.",
            "upiId": "",
            "upiPayeeName": "FENIX PREMIUM STORE",
            "upiEnabled": True,
            "qrEnabled": True,
            "supportHandle": "@fenix_support",
            "currency": "INR",
        }

    # ---------------------------------------------------------
    # Customers
    # ---------------------------------------------------------
    def ensure_customer(
        self, telegram_id: int, display_name: str, username: str = ""
    ) -> Dict[str, Any]:
        doc_id = f"tg_{telegram_id}"
        ref = self.db.collection("customers").document(doc_id)
        snap = ref.get()
        if snap.exists:
            data = snap.to_dict() or {}
            # Keep display name / username fresh
            updates: Dict[str, Any] = {}
            if display_name and data.get("displayName") != display_name:
                updates["displayName"] = display_name[:80]
            if username != data.get("username", ""):
                updates["username"] = username[:64]
            if updates:
                updates["updatedAt"] = firestore.SERVER_TIMESTAMP
                ref.update(updates)
                data.update(updates)
            return data

        now = firestore.SERVER_TIMESTAMP
        record = {
            "id": doc_id,
            "ownerUid": doc_id,
            "customerCode": _generate_customer_code(telegram_id),
            "telegramId": str(telegram_id),
            "username": (username or "")[:64],
            "displayName": (display_name or "Customer")[:80],
            "email": "",
            "blocked": False,
            "blockReason": "",
            "totalOrders": 0,
            "totalSpentInr": 0,
            "createdAt": now,
            "updatedAt": now,
        }
        ref.set(record)
        return record

    def update_customer_email(self, telegram_id: int, email: str) -> None:
        doc_id = f"tg_{telegram_id}"
        self.db.collection("customers").document(doc_id).update(
            {
                "email": email.strip().lower()[:254],
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
        )

    def get_all_customer_telegram_ids(self) -> List[int]:
        docs = self.db.collection("customers").stream()
        ids: List[int] = []
        for doc in docs:
            data = doc.to_dict() or {}
            raw = str(data.get("telegramId", "")).strip()
            if raw.isdigit() and not data.get("blocked", False):
                ids.append(int(raw))
        return ids

    # ---------------------------------------------------------
    # Products
    # ---------------------------------------------------------
    def list_available_products(self) -> List[Dict[str, Any]]:
        query = (
            self.db.collection("products")
            .where(filter=FieldFilter("available", "==", True))
            .order_by("sortOrder")
            .limit(50)
        )
        return [doc.to_dict() for doc in query.stream() if doc.to_dict()]

    def get_product(self, product_id: str) -> Optional[Dict[str, Any]]:
        doc = self.db.collection("products").document(product_id).get()
        return doc.to_dict() if doc.exists else None

    # ---------------------------------------------------------
    # Orders
    # ---------------------------------------------------------
    def create_order(
        self,
        customer: Dict[str, Any],
        product: Dict[str, Any],
        email: str,
        payment_method: str,
        processing_minutes: int,
    ) -> Dict[str, Any]:
        order_id = _generate_id("ord")
        order_code = _generate_order_code()
        now = firestore.SERVER_TIMESTAMP
        order = {
            "id": order_id,
            "orderCode": order_code,
            "customerId": customer["id"],
            "ownerUid": customer["ownerUid"],
            "customerName": customer["displayName"],
            "customerEmail": email.strip().lower(),
            "telegramId": str(customer["telegramId"]),
            "productId": product["id"],
            "productName": product["name"],
            "durationLabel": product["durationLabel"],
            "amountInr": float(product["priceInr"]),
            "paymentMethod": payment_method if payment_method in ("upi", "qr") else "upi",
            "paymentReference": "",
            "paymentStatus": "unpaid",
            "status": "pending",
            "assignedVoucherId": "",
            "deliveredCode": "",
            "processingMinutes": int(processing_minutes),
            "adminNote": "",
            "customerNotified": False,
            "createdAt": now,
            "updatedAt": now,
        }
        self.db.collection("orders").document(order_id).set(order)
        self.db.collection("customers").document(customer["id"]).update(
            {
                "email": email.strip().lower(),
                "totalOrders": firestore.Increment(1),
                "updatedAt": now,
            }
        )
        return order

    def submit_payment_reference(
        self, order_id: str, telegram_id: int, utr_reference: str
    ) -> Optional[Dict[str, Any]]:
        ref = self.db.collection("orders").document(order_id)
        snap = ref.get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        if str(data.get("telegramId")) != str(telegram_id):
            return None
        if data.get("status") != "pending":
            return None
        # Never mark paid automatically — strictly awaiting manual admin verification
        ref.update(
            {
                "paymentReference": utr_reference.strip()[:80],
                "paymentStatus": "awaiting_verification",
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
        )
        data["paymentReference"] = utr_reference.strip()[:80]
        data["paymentStatus"] = "awaiting_verification"
        return data

    def list_customer_orders(self, telegram_id: int, limit_count: int = 10) -> List[Dict[str, Any]]:
        query = (
            self.db.collection("orders")
            .where(filter=FieldFilter("telegramId", "==", str(telegram_id)))
            .order_by("createdAt", direction=firestore.Query.DESCENDING)
            .limit(limit_count)
        )
        return [doc.to_dict() for doc in query.stream() if doc.to_dict()]

    def get_order(self, order_id: str) -> Optional[Dict[str, Any]]:
        doc = self.db.collection("orders").document(order_id).get()
        return doc.to_dict() if doc.exists else None

    def update_order_status_by_admin(
        self, order_id: str, status: str, admin_telegram_id: int
    ) -> Optional[Dict[str, Any]]:
        if status not in ("approved", "rejected", "completed"):
            return None
        ref = self.db.collection("orders").document(order_id)
        snap = ref.get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        now = firestore.SERVER_TIMESTAMP

        # Security safeguard: never auto-complete without verified payment
        if status == "completed" and data.get("paymentStatus") != "verified":
            return {"error": "payment_not_verified", "order": data}

        updates: Dict[str, Any] = {
            "status": status,
            "customerNotified": True,
            "adminNote": f"Updated via Telegram Admin ({admin_telegram_id})",
            "updatedAt": now,
        }
        if status == "approved":
            updates["paymentStatus"] = "verified"
            tx_id = _generate_id("tx")
            self.db.collection("transactions").document(tx_id).set(
                {
                    "id": tx_id,
                    "orderId": order_id,
                    "orderCode": data["orderCode"],
                    "customerId": data["customerId"],
                    "amountInr": float(data["amountInr"]),
                    "paymentMethod": data.get("paymentMethod", "upi"),
                    "referenceId": data.get("paymentReference", ""),
                    "type": "payment_verified",
                    "verifiedBy": f"telegram_admin_{admin_telegram_id}@bot.local",
                    "note": "Manual payment verification via Telegram Admin Bot",
                    "createdAt": now,
                }
            )
            self.db.collection("customers").document(data["customerId"]).update(
                {
                    "totalSpentInr": firestore.Increment(float(data["amountInr"])),
                    "updatedAt": now,
                }
            )
        elif status == "rejected":
            updates["paymentStatus"] = "rejected"

        ref.update(updates)
        data.update(updates)
        return data

    # ---------------------------------------------------------
    # Support Tickets
    # ---------------------------------------------------------
    def create_support_ticket(
        self, customer: Dict[str, Any], subject: str, message: str, order_code: str = ""
    ) -> Dict[str, Any]:
        ticket_id = _generate_id("tkt")
        now = firestore.SERVER_TIMESTAMP
        ticket = {
            "id": ticket_id,
            "customerId": customer["id"],
            "ownerUid": customer["ownerUid"],
            "customerName": customer["displayName"],
            "customerEmail": customer.get("email", ""),
            "telegramId": str(customer["telegramId"]),
            "orderCode": order_code[:32],
            "subject": subject[:120],
            "message": message[:1500],
            "status": "open",
            "adminReply": "",
            "handledBy": "",
            "createdAt": now,
            "updatedAt": now,
        }
        self.db.collection("supportTickets").document(ticket_id).set(ticket)
        return ticket

    # ---------------------------------------------------------
    # Real-Time Watchers (sync Admin Dashboard -> Telegram Bot)
    # ---------------------------------------------------------
    def watch_order_updates(self, callback: Callable[[Dict[str, Any]], None]) -> None:
        initialized = False

        def on_snapshot(col_snapshot: Any, changes: Any, read_time: Any) -> None:
            nonlocal initialized
            if not initialized:
                initialized = True
                return
            for change in changes:
                if change.type.name == "MODIFIED":
                    data = change.document.to_dict() or {}
                    callback(data)

        watcher = self.db.collection("orders").on_snapshot(on_snapshot)
        self._watchers.append(watcher)

    def watch_announcements(self, callback: Callable[[Dict[str, Any]], None]) -> None:
        initialized = False

        def on_snapshot(col_snapshot: Any, changes: Any, read_time: Any) -> None:
            nonlocal initialized
            if not initialized:
                initialized = True
                return
            for change in changes:
                if change.type.name == "ADDED":
                    data = change.document.to_dict() or {}
                    if data.get("status") == "queued":
                        callback(data)

        watcher = self.db.collection("announcements").on_snapshot(on_snapshot)
        self._watchers.append(watcher)

    def mark_announcement_sent(self, announcement_id: str, sent_count: int) -> None:
        self.db.collection("announcements").document(announcement_id).update(
            {
                "status": "sent",
                "sentCount": sent_count,
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }
        )

    def stop_watchers(self) -> None:
        for w in self._watchers:
            try:
                w.unsubscribe()
            except Exception:
                pass
        self._watchers.clear()
