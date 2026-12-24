# Smart Price Alert — Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Every `users/{userId}`, `users/{userId}/private/{docId}`, `products/{productId}`, `priceHistory/{entryId}`, and `notifications/{notificationId}` document is strictly scoped to its authenticated, email-verified owner (`request.auth.uid`).
2. **PII Isolation**: User email and WhatsApp phone number live exclusively in `users/{userId}/private/settings`, never in the root profile document.
3. **Referential Integrity**: A `priceHistory` entry or `notifications` alert cannot be created unless its parent `products/{productId}` exists and is owned by `request.auth.uid`.
4. **Temporal & Immutable Integrity**: `ownerId`, `uid`, `productId`, `dedupeKey`, and `createdAt` cannot be modified after creation. Server timestamps (`request.time`) are enforced for `createdAt`, `updatedAt`, and `recordedAt`.
5. **Deduplicated Notifications**: Notifications use a deterministic `dedupeKey` ID so identical price drop events cannot create duplicate alerts.
6. **Strict Schema Enforcement**: Unknown/shadow fields are rejected on create (`hasOnly`) and update (`affectedKeys().hasOnly(...)`). All strings have length bounds and numeric prices are bounded (`0 <= price <= 10000000`).

## 2. Dirty Dozen Adversarial Payloads
1. **Spoofed Owner Create**: Create `/products/p1` with `ownerId: "victim-uid"` as `attacker-uid` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Create `/products/p1` including extra field `isAdmin: true` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Create `/products/p1` when `email_verified == false` -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: `GET /users/victim/private/settings` as `attacker` -> `PERMISSION_DENIED`.
5. **Blanket Product List**: `LIST /products` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
6. **Immutable Owner Rewrite**: `UPDATE /products/p1` changing `ownerId` -> `PERMISSION_DENIED`.
7. **Orphan Price History Entry**: Create `/products/nonexistent/priceHistory/h1` -> `PERMISSION_DENIED`.
8. **Cross-User Price History Write**: Create `/products/victimProduct/priceHistory/h1` as `attacker` -> `PERMISSION_DENIED`.
9. **Notification Message Tampering**: `UPDATE /notifications/n1` modifying `dropAmount` or `discountPercent` -> `PERMISSION_DENIED`.
10. **Oversized ID Poisoning**: Create `/products/<200-char-junk>` -> `PERMISSION_DENIED`.
11. **Invalid Price Scheme / Value Poisoning**: `UPDATE /products/p1` with `currentPrice: -500` or `url: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
12. **Client-Spoofed Timestamp**: Create `/products/p1` with `createdAt: "1999-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
