"""Entrypoint for FENIX PREMIUM STORE Python Telegram Bot."""

from __future__ import annotations

import asyncio
import logging

from telegram.ext import ApplicationBuilder

from config import load_config
from firebase_service import FirebaseStoreService
from handlers import register_handlers

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("fenix.bot")


def main() -> None:
    config = load_config()
    store = FirebaseStoreService(config)

    app = ApplicationBuilder().token(config.telegram_bot_token).build()
    register_handlers(app, config, store)

    loop = asyncio.get_event_loop()

    def on_order_update(order: dict) -> None:
        tg_id = str(order.get("telegramId", "")).strip()
        if not tg_id.isdigit():
            return
        status = str(order.get("status", "")).upper()
        code = order.get("orderCode", "")
        text = f"Live Order Update — {code}\nStatus: {status}"
        if order.get("deliveredCode") and status == "COMPLETED":
            text += f"\nAuthorized Code: {order['deliveredCode']}"
        asyncio.run_coroutine_threadsafe(
            app.bot.send_message(chat_id=int(tg_id), text=text), loop
        )

    def on_announcement(item: dict) -> None:
        title = item.get("title", "Announcement")
        message = item.get("message", "")
        payload = f"{title}\n\n{message}"

        async def dispatch() -> None:
            sent = 0
            if item.get("targetType") == "individual":
                raw = str(item.get("targetTelegramId", "")).strip()
                if raw.isdigit():
                    await app.bot.send_message(chat_id=int(raw), text=payload)
                    sent = 1
            else:
                for cid in store.get_all_customer_telegram_ids():
                    try:
                        await app.bot.send_message(chat_id=cid, text=payload)
                        sent += 1
                    except Exception:
                        pass
            store.mark_announcement_sent(item["id"], sent)

        asyncio.run_coroutine_threadsafe(dispatch(), loop)

    store.watch_order_updates(on_order_update)
    store.watch_announcements(on_announcement)

    logger.info("FENIX PREMIUM STORE bot started with Firestore DB %s", config.firestore_database_id)
    try:
        app.run_polling(drop_pending_updates=True)
    finally:
        store.stop_watchers()


if __name__ == "__main__":
    main()
