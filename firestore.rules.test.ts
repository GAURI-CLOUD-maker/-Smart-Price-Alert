/**
 * Security Rules Verification Spec for Smart Price Alert
 * Documents expected outcomes for the 12 adversarial payloads in security_spec.md.
 * Run with @firebase/rules-unit-testing when a local Firestore emulator is available.
 */
export interface RuleTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  reason: string;
}

export const dirtyDozenCases: RuleTestCase[] = [
  { id: 1, name: 'Spoofed Owner Create', operation: 'create', path: '/products/p1', expected: 'PERMISSION_DENIED', reason: 'ownerId != request.auth.uid' },
  { id: 2, name: 'Shadow Field Injection', operation: 'create', path: '/products/p1', expected: 'PERMISSION_DENIED', reason: 'hasOnly blocks unknown key isAdmin' },
  { id: 3, name: 'Unverified Email Write', operation: 'create', path: '/products/p1', expected: 'PERMISSION_DENIED', reason: 'isVerified requires email_verified == true' },
  { id: 4, name: 'Cross-User PII Read', operation: 'get', path: '/users/victim/private/settings', expected: 'PERMISSION_DENIED', reason: 'isOwner(userId) blocks non-owners' },
  { id: 5, name: 'Blanket Product List', operation: 'list', path: '/products', expected: 'PERMISSION_DENIED', reason: 'list enforces resource.data.ownerId == request.auth.uid' },
  { id: 6, name: 'Immutable Owner Rewrite', operation: 'update', path: '/products/p1', expected: 'PERMISSION_DENIED', reason: 'incoming().ownerId == existing().ownerId' },
  { id: 7, name: 'Orphan Price History Entry', operation: 'create', path: '/products/nonexistent/priceHistory/h1', expected: 'PERMISSION_DENIED', reason: 'exists(parent product) fails' },
  { id: 8, name: 'Cross-User Price History Write', operation: 'create', path: '/products/victimProduct/priceHistory/h1', expected: 'PERMISSION_DENIED', reason: 'parent get().data.ownerId != request.auth.uid' },
  { id: 9, name: 'Notification Message Tampering', operation: 'update', path: '/notifications/n1', expected: 'PERMISSION_DENIED', reason: 'update only permits read and updatedAt' },
  { id: 10, name: 'Oversized ID Poisoning', operation: 'create', path: '/products/' + 'a'.repeat(200), expected: 'PERMISSION_DENIED', reason: 'isValidId enforces <= 128 chars' },
  { id: 11, name: 'Value Poisoning Negative Price', operation: 'update', path: '/products/p1', expected: 'PERMISSION_DENIED', reason: 'isValidPrice enforces >= 0' },
  { id: 12, name: 'Client-Spoofed Timestamp', operation: 'create', path: '/products/p1', expected: 'PERMISSION_DENIED', reason: 'createdAt == request.time required' }
];
