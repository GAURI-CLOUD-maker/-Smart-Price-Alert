# Smart Price Alert — Python Background Worker

Standalone Python scraping and scheduled price-monitoring worker using **BeautifulSoup**, **APScheduler**, **PostgreSQL**, **Email SMTP**, and **WhatsApp Cloud API**.

## Setup

1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

2. Initialize PostgreSQL schema:
   ```bash
   psql -h "$PGHOST" -U "$PGUSER" -d "$PGDATABASE" -f schema.sql
   ```

3. Set environment variables:
   - `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGSSLMODE`
   - `MONITOR_INTERVAL_MINUTES` (default `15`, minimum `5`)
   - Optional Email SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
   - Optional WhatsApp Cloud API: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`

4. Test a single product URL:
   ```bash
   python scraper.py "https://www.amazon.in/dp/EXAMPLE"
   ```

5. Start the scheduled worker:
   ```bash
   python scheduler.py
   ```
