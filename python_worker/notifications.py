"""
Smart Price Alert - Email SMTP & WhatsApp Cloud API Notification Senders
Uses environment variables exclusively (never hardcodes credentials).
"""

from __future__ import annotations

import html
import os
import re
import smtplib
from email.message import EmailMessage
from typing import Tuple

import requests


def format_currency(amount: float, currency: str = "INR") -> str:
    symbol = "$" if currency == "USD" else "₹"
    if float(amount).is_integer():
        return f"{symbol}{int(amount):,}"
    return f"{symbol}{amount:,.2f}"


def build_alert_text(
    product_name: str,
    previous_price: float,
    current_price: float,
    drop_amount: float,
    discount_percent: float,
    product_url: str,
    currency: str = "INR",
) -> str:
    return "\n".join(
        [
            "PRICE DROP ALERT!",
            "",
            "Your tracked product price has decreased!",
            "",
            f"Product: {product_name}",
            f"Previous Price: {format_currency(previous_price, currency)}",
            f"Current Price: {format_currency(current_price, currency)}",
            f"Price Drop: {format_currency(drop_amount, currency)}",
            f"Discount: {discount_percent}%",
            "",
            f"Check the product now: {product_url}",
        ]
    )


def send_email_alert(
    recipient_email: str,
    product_name: str,
    previous_price: float,
    current_price: float,
    drop_amount: float,
    discount_percent: float,
    product_url: str,
    currency: str = "INR",
) -> Tuple[str, str]:
    host = os.getenv("SMTP_HOST", "").strip()
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASS", "").strip()
    if not (host and user and password):
        return "not_configured", "SMTP environment variables are not configured."

    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", (recipient_email or "").strip()):
        return "failed", "Recipient email address is invalid."

    port = int(os.getenv("SMTP_PORT", "587"))
    use_ssl = os.getenv("SMTP_SECURE", "false").lower() == "true" or port == 465
    sender = os.getenv("SMTP_FROM", user)

    plain = build_alert_text(
        product_name, previous_price, current_price, drop_amount, discount_percent, product_url, currency
    )
    safe_name = html.escape(product_name)
    safe_url = html.escape(product_url)
    html_body = f"""
    <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7f0;border-radius:12px;">
      <h2 style="color:#4f46e5;margin:0 0 8px;">Price Drop Alert!</h2>
      <p style="color:#334155;margin:0 0 16px;">Your tracked product price has decreased.</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;color:#0f172a;">
        <tr><td style="padding:6px 0;color:#64748b;">Product</td><td style="text-align:right;font-weight:600;">{safe_name}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">Previous Price</td><td style="text-align:right;text-decoration:line-through;">{format_currency(previous_price, currency)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">Current Price</td><td style="text-align:right;font-weight:700;color:#047857;">{format_currency(current_price, currency)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">Price Drop</td><td style="text-align:right;font-weight:600;">{format_currency(drop_amount, currency)} ({discount_percent}% off)</td></tr>
      </table>
      <p style="margin:20px 0 0;">
        <a href="{safe_url}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Check the Product Now</a>
      </p>
    </div>
    """

    msg = EmailMessage()
    msg["Subject"] = f"Price Drop Alert: {product_name[:80]} dropped {discount_percent}%"
    msg["From"] = sender
    msg["To"] = recipient_email.strip()
    msg.set_content(plain)
    msg.add_alternative(html_body, subtype="html")

    try:
        if use_ssl:
            with smtplib.SMTP_SSL(host, port, timeout=15) as server:
                server.login(user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as server:
                server.starttls()
                server.login(user, password)
                server.send_message(msg)
        return "sent", "Email alert delivered."
    except Exception as exc:
        return "failed", f"SMTP error: {exc}"


def send_whatsapp_alert(
    whatsapp_number: str,
    product_name: str,
    previous_price: float,
    current_price: float,
    drop_amount: float,
    discount_percent: float,
    product_url: str,
    currency: str = "INR",
) -> Tuple[str, str]:
    token = os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip()
    phone_number_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    api_version = os.getenv("WHATSAPP_API_VERSION", "v21.0").strip()

    if not (token and phone_number_id):
        return "not_configured", "WhatsApp Cloud API environment variables are not configured."

    cleaned_phone = re.sub(r"[\s\-+]", "", whatsapp_number or "")
    if not re.fullmatch(r"[1-9]\d{7,14}", cleaned_phone):
        return "failed", "WhatsApp phone number is invalid (use E.164 format)."

    body = build_alert_text(
        product_name, previous_price, current_price, drop_amount, discount_percent, product_url, currency
    )
    endpoint = f"https://graph.facebook.com/{api_version}/{phone_number_id}/messages"
    try:
        resp = requests.post(
            endpoint,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json={
                "messaging_product": "whatsapp",
                "to": cleaned_phone,
                "type": "text",
                "text": {"body": body},
            },
            timeout=15,
        )
        if resp.ok:
            return "sent", "WhatsApp alert delivered."
        return "failed", f"WhatsApp API returned HTTP {resp.status_code}."
    except requests.RequestException as exc:
        return "failed", f"WhatsApp API error: {exc}"
