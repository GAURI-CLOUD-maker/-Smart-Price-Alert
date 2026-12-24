"""
Smart Price Alert - Background Price Monitoring Scheduler (APScheduler + PostgreSQL)

Periodically checks due products using scraper.py, calculates exact discounts,
records immutable price_history rows, prevents duplicate alerts via a UNIQUE
dedupe_key constraint in PostgreSQL, and triggers Email SMTP / WhatsApp Cloud API
notifications when prices decrease.
"""

from __future__ import annotations

import logging
import os
import signal
import sys
from datetime import datetime, timezone
from decimal import Decimal

import psycopg2
from psycopg2.extras import RealDictCursor
from apscheduler.schedulers.blocking import BlockingScheduler
from dotenv import load_dotenv

from notifications import send_email_alert, send_whatsapp_alert, build_alert_text
from scraper import scrape_product

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("smart_price_alert_scheduler")


def get_db_connection():
    """Connect to PostgreSQL using structured environment parameters."""
    return psycopg2.connect(
        host=os.environ["PGHOST"],
        port=int(os.getenv("PGPORT", "5432")),
        dbname=os.environ["PGDATABASE"],
        user=os.environ["PGUSER"],
        password=os.environ["PGPASSWORD"],
        sslmode=os.getenv("PGSSLMODE", "prefer"),
    )


def make_dedupe_key(product_id: str, previous_price: float, current_price: float) -> str:
    prev_paise = int(round(previous_price * 100))
    curr_paise = int(round(current_price * 100))
    return f"drop_{product_id}_{prev_paise}_{curr_paise}"[:128]


def check_due_products() -> None:
    conn = None
    try:
        conn = get_db_connection()
        conn.autocommit = False

        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT
                    p.id, p.user_id, p.name, p.url, p.platform, p.image_url,
                    p.current_price, p.previous_price, p.target_price,
                    p.lowest_price, p.highest_price, p.currency, p.status,
                    p.check_interval_minutes, p.last_drop_notified_price,
                    u.email, u.whatsapp_number,
                    u.email_alerts_enabled, u.whatsapp_alerts_enabled, u.web_alerts_enabled
                FROM products p
                INNER JOIN users u ON u.id = p.user_id
                WHERE p.extraction_mode = 'auto'
                  AND p.status <> 'paused'
                  AND (
                    p.last_checked_at IS NULL
                    OR p.last_checked_at <= NOW() - make_interval(mins => p.check_interval_minutes)
                  )
                ORDER BY p.last_checked_at ASC NULLS FIRST
                LIMIT 25
                """
            )
            products = cur.fetchall()

        if not products:
            logger.info("No products due for automatic price check.")
            return

        logger.info("Checking %d due product(s)...", len(products))

        for prod in products:
            now_utc = datetime.now(timezone.utc)
            try:
                result = scrape_product(prod["url"])
            except Exception as exc:
                logger.warning("Skipping %s due to invalid URL or error: %s", prod["id"], exc)
                continue

            with conn.cursor() as cur:
                if not result.extraction_available or result.current_price is None:
                    cur.execute(
                        """
                        UPDATE products
                        SET status = CASE WHEN status = 'paused' THEN status ELSE 'manual_only' END,
                            extraction_mode = 'manual',
                            last_extraction_note = %s,
                            last_checked_at = %s,
                            updated_at = NOW()
                        WHERE id = %s
                        """,
                        (result.reason[:300], now_utc, prod["id"]),
                    )
                    conn.commit()
                    logger.info("Fallback to manual entry for %s: %s", prod["name"], result.reason)
                    continue

                prev_price = float(Decimal(str(prod["current_price"])))
                new_price = float(result.current_price)
                target_price = float(Decimal(str(prod["target_price"])))
                lowest_price = min(float(Decimal(str(prod["lowest_price"]))), new_price)
                highest_price = max(float(Decimal(str(prod["highest_price"]))), new_price)

                diff = round(new_price - prev_price, 2)
                pct = round((abs(diff) / prev_price) * 100, 1) if prev_price > 0 else 0.0
                is_drop = diff < 0
                is_increase = diff > 0

                if new_price <= target_price and target_price > 0:
                    next_status = "target_reached"
                elif is_drop:
                    next_status = "price_drop"
                elif is_increase:
                    next_status = "price_increase"
                else:
                    next_status = "active"

                cur.execute(
                    """
                    UPDATE products
                    SET previous_price = %s,
                        current_price = %s,
                        lowest_price = %s,
                        highest_price = %s,
                        status = %s,
                        image_url = CASE WHEN %s <> '' THEN %s ELSE image_url END,
                        last_extraction_note = %s,
                        last_checked_at = %s,
                        updated_at = NOW()
                    WHERE id = %s
                    """,
                    (
                        prev_price,
                        new_price,
                        lowest_price,
                        highest_price,
                        next_status,
                        result.image_url,
                        result.image_url,
                        result.reason[:300],
                        now_utc,
                        prod["id"],
                    ),
                )

                cur.execute(
                    """
                    INSERT INTO price_history (
                        product_id, user_id, price, previous_price,
                        change_amount, change_percent, source, note, recorded_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, 'auto', %s, %s)
                    """,
                    (
                        prod["id"],
                        prod["user_id"],
                        new_price,
                        prev_price,
                        diff,
                        pct,
                        "Scheduled automatic price check",
                        now_utc,
                    ),
                )

                if is_drop:
                    drop_amount = abs(diff)
                    dedupe_key = make_dedupe_key(str(prod["id"]), prev_price, new_price)
                    title = f"Price drop on {prod['name'][:120]} ({pct}% off)"
                    message = build_alert_text(
                        prod["name"],
                        prev_price,
                        new_price,
                        drop_amount,
                        pct,
                        prod["url"],
                        prod["currency"],
                    )

                    # Insert notification atomically using UNIQUE dedupe_key to guarantee zero duplicates
                    cur.execute(
                        """
                        INSERT INTO notifications (
                            user_id, product_id, dedupe_key, previous_price, current_price,
                            drop_amount, discount_percent, title, message,
                            email_status, whatsapp_status
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'disabled', 'disabled')
                        ON CONFLICT (dedupe_key) DO NOTHING
                        RETURNING id
                        """,
                        (
                            prod["user_id"],
                            prod["id"],
                            dedupe_key,
                            prev_price,
                            new_price,
                            drop_amount,
                            pct,
                            title,
                            message,
                        ),
                    )
                    inserted = cur.fetchone()
                    conn.commit()

                    if inserted:
                        notif_id = inserted[0]
                        email_status = "disabled"
                        whatsapp_status = "disabled"

                        if prod["email_alerts_enabled"]:
                            email_status, _ = send_email_alert(
                                prod["email"],
                                prod["name"],
                                prev_price,
                                new_price,
                                drop_amount,
                                pct,
                                prod["url"],
                                prod["currency"],
                            )

                        if prod["whatsapp_alerts_enabled"] and prod["whatsapp_number"]:
                            whatsapp_status, _ = send_whatsapp_alert(
                                prod["whatsapp_number"],
                                prod["name"],
                                prev_price,
                                new_price,
                                drop_amount,
                                pct,
                                prod["url"],
                                prod["currency"],
                            )

                        cur.execute(
                            """
                            UPDATE notifications
                            SET email_status = %s, whatsapp_status = %s
                            WHERE id = %s
                            """,
                            (email_status, whatsapp_status, notif_id),
                        )
                        cur.execute(
                            "UPDATE products SET last_drop_notified_price = %s WHERE id = %s",
                            (new_price, prod["id"]),
                        )
                        conn.commit()
                        logger.info(
                            "Alert dispatched for %s (drop %.2f, %.1f%%, email=%s, whatsapp=%s)",
                            prod["name"],
                            drop_amount,
                            pct,
                            email_status,
                            whatsapp_status,
                        )
                    else:
                        logger.info("Duplicate alert suppressed for %s (%s).", prod["name"], dedupe_key)
                else:
                    conn.commit()

    except Exception as exc:
        if conn:
            conn.rollback()
        logger.error("Scheduler run failed: %s", exc)
    finally:
        if conn:
            conn.close()


def main() -> None:
    interval_minutes = max(5, int(os.getenv("MONITOR_INTERVAL_MINUTES", "15")))
    scheduler = BlockingScheduler(timezone="UTC")
    scheduler.add_job(
        check_due_products,
        trigger="interval",
        minutes=interval_minutes,
        id="price_check_job",
        max_instances=1,
        coalesce=True,
    )

    def handle_shutdown(signum, _frame):
        logger.info("Received signal %s; shutting down scheduler.", signum)
        scheduler.shutdown(wait=False)
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_shutdown)
    signal.signal(signal.SIGTERM, handle_shutdown)

    logger.info("Starting Smart Price Alert scheduler (every %d minutes)...", interval_minutes)
    check_due_products()
    scheduler.start()


if __name__ == "__main__":
    main()
