import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './error-handler';
import {
  buildDedupeKey,
  calculatePriceChange,
  formatAlertMessage
} from './format';
import {
  SCHEMA_LIMITS,
  type ChannelAvailability,
  type CurrencyCode,
  type ExtractionMode,
  type InspectResult,
  type Platform,
  type PriceHistoryEntry,
  type PriceNotification,
  type ProductStatus,
  type TrackedProduct,
  type UserPrivateSettings,
  type UserProfile
} from '../types/models';

async function getIdTokenOrThrow(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to perform this action.');
  return user.getIdToken();
}

// ---------------- Backend API Calls ----------------

export async function fetchChannelAvailability(): Promise<ChannelAvailability> {
  try {
    const res = await fetch('/api/config/channels');
    if (!res.ok) return { emailConfigured: false, whatsappConfigured: false };
    return (await res.json()) as ChannelAvailability;
  } catch {
    return { emailConfigured: false, whatsappConfigured: false };
  }
}

export async function inspectProductUrlApi(url: string): Promise<InspectResult> {
  const token = await getIdTokenOrThrow();
  const res = await fetch('/api/products/inspect', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ url: url.trim() })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not inspect this product URL.');
  }
  return data as InspectResult;
}

export async function checkProductPriceApi(url: string): Promise<InspectResult> {
  const token = await getIdTokenOrThrow();
  const res = await fetch('/api/products/check-price', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ url: url.trim() })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Price check failed for this product URL.');
  }
  return data as InspectResult;
}

async function dispatchExternalAlertApi(payload: {
  dedupeKey: string;
  productName: string;
  productUrl: string;
  previousPrice: number;
  currentPrice: number;
  dropAmount: number;
  discountPercent: number;
  currency: CurrencyCode;
  recipientEmail?: string;
  whatsappNumber?: string;
  sendEmail: boolean;
  sendWhatsapp: boolean;
}): Promise<{
  emailStatus: 'sent' | 'not_configured' | 'disabled' | 'failed' | 'skipped';
  whatsappStatus: 'sent' | 'not_configured' | 'disabled' | 'failed' | 'skipped';
}> {
  try {
    const token = await getIdTokenOrThrow();
    const res = await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return { emailStatus: 'failed', whatsappStatus: 'failed' };
    const data = await res.json();
    return {
      emailStatus: data.emailStatus || 'skipped',
      whatsappStatus: data.whatsappStatus || 'skipped'
    };
  } catch {
    return { emailStatus: 'failed', whatsappStatus: 'failed' };
  }
}

export async function submitContactApi(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<{ success: boolean; deliveredByEmail: boolean }> {
  const res = await fetch('/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not send your message.');
  return data;
}

// ---------------- User Profile & Private Settings ----------------

export async function ensureUserDocuments(
  uid: string,
  displayName: string,
  email: string,
  photoUrl?: string | null
): Promise<void> {
  const safeName = (displayName || email.split('@')[0] || 'Shopper').trim().slice(0, SCHEMA_LIMITS.displayNameMax);
  const safePhoto = photoUrl && /^https?:\/\//i.test(photoUrl) ? photoUrl.slice(0, 500) : '';

  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: safeName,
        ...(safePhoto ? { photoUrl: safePhoto } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const settingsRef = doc(db, 'users', uid, 'private', 'settings');
  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      await setDoc(settingsRef, {
        ownerId: uid,
        email: email.trim().slice(0, 200),
        whatsappNumber: '',
        emailAlertsEnabled: true,
        whatsappAlertsEnabled: false,
        webAlertsEnabled: true,
        checkIntervalMinutes: 60,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/settings`);
  }
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function loadUserPrivateSettings(uid: string): Promise<UserPrivateSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'settings'));
    return snap.exists() ? (snap.data() as UserPrivateSettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/settings`);
  }
}

export async function saveUserPrivateSettings(
  uid: string,
  settings: {
    email: string;
    whatsappNumber: string;
    emailAlertsEnabled: boolean;
    whatsappAlertsEnabled: boolean;
    webAlertsEnabled: boolean;
    checkIntervalMinutes: number;
  }
): Promise<void> {
  const interval = Math.min(
    SCHEMA_LIMITS.intervalMax,
    Math.max(SCHEMA_LIMITS.intervalMin, Math.round(settings.checkIntervalMinutes || 60))
  );
  const cleanedPhone = settings.whatsappNumber
    .replace(/[^\d+\s\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  const ref = doc(db, 'users', uid, 'private', 'settings');
  try {
    const snap = await getDoc(ref);
    const payload = {
      ownerId: uid,
      email: settings.email.trim().slice(0, 200),
      whatsappNumber: cleanedPhone,
      emailAlertsEnabled: Boolean(settings.emailAlertsEnabled),
      whatsappAlertsEnabled: Boolean(settings.whatsappAlertsEnabled),
      webAlertsEnabled: Boolean(settings.webAlertsEnabled),
      checkIntervalMinutes: interval,
      updatedAt: serverTimestamp()
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        email: payload.email,
        whatsappNumber: payload.whatsappNumber,
        emailAlertsEnabled: payload.emailAlertsEnabled,
        whatsappAlertsEnabled: payload.whatsappAlertsEnabled,
        webAlertsEnabled: payload.webAlertsEnabled,
        checkIntervalMinutes: payload.checkIntervalMinutes,
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/settings`);
  }
}

// ---------------- Products ----------------

export async function loadProducts(uid: string): Promise<TrackedProduct[]> {
  try {
    const q = query(collection(db, 'products'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TrackedProduct, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function addTrackedProduct(
  uid: string,
  input: {
    name: string;
    url: string;
    platform: Platform;
    imageUrl?: string;
    category?: string;
    currentPrice: number;
    targetPrice: number;
    currency: CurrencyCode;
    extractionMode: ExtractionMode;
    checkIntervalMinutes: number;
    lastExtractionNote?: string;
  }
): Promise<TrackedProduct> {
  const cleanName = input.name.trim().slice(0, SCHEMA_LIMITS.productNameMax);
  const cleanUrl = input.url.trim().slice(0, SCHEMA_LIMITS.urlMax);
  const cleanImage =
    input.imageUrl && (/^https?:\/\//i.test(input.imageUrl) || input.imageUrl.startsWith('/src/assets/images/'))
      ? input.imageUrl.trim().slice(0, SCHEMA_LIMITS.urlMax)
      : '';
  const price = Math.max(0, Math.min(SCHEMA_LIMITS.priceMax, Math.round(input.currentPrice * 100) / 100));
  const target = Math.max(0, Math.min(SCHEMA_LIMITS.priceMax, Math.round(input.targetPrice * 100) / 100));
  const interval = Math.max(
    SCHEMA_LIMITS.intervalMin,
    Math.min(SCHEMA_LIMITS.intervalMax, Math.round(input.checkIntervalMinutes || 60))
  );
  const status: ProductStatus =
    input.extractionMode === 'manual'
      ? 'manual_only'
      : target > 0 && price <= target
        ? 'target_reached'
        : 'active';

  const productRef = doc(collection(db, 'products'));
  const historyRef = doc(collection(db, 'products', productRef.id, 'priceHistory'));

  const productPayload = {
    ownerId: uid,
    name: cleanName,
    url: cleanUrl,
    platform: input.platform,
    ...(cleanImage ? { imageUrl: cleanImage } : {}),
    ...(input.category ? { category: input.category.trim().slice(0, SCHEMA_LIMITS.categoryMax) } : {}),
    currentPrice: price,
    previousPrice: price,
    targetPrice: target,
    lowestPrice: price,
    highestPrice: price,
    currency: input.currency,
    status,
    extractionMode: input.extractionMode,
    checkIntervalMinutes: interval,
    ...(input.lastExtractionNote
      ? { lastExtractionNote: input.lastExtractionNote.trim().slice(0, SCHEMA_LIMITS.extractionNoteMax) }
      : {}),
    lastCheckedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    // Commit parent product first so Firestore rules' exists()/get() parent check passes for priceHistory
    await setDoc(productRef, productPayload);
    await setDoc(historyRef, {
      ownerId: uid,
      productId: productRef.id,
      price,
      previousPrice: price,
      changeAmount: 0,
      changePercent: 0,
      source: 'initial',
      note:
        input.extractionMode === 'manual'
          ? 'Initial price entered manually'
          : 'Initial price verified from store page',
      recordedAt: serverTimestamp()
    });
    return { id: productRef.id, ...productPayload } as unknown as TrackedProduct;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${productRef.id}`);
  }
}

export async function recordProductPriceUpdate(
  uid: string,
  product: TrackedProduct,
  newPriceRaw: number,
  source: 'auto' | 'manual',
  settings: UserPrivateSettings | null,
  options?: { note?: string; imageUrl?: string; name?: string; extractionMode?: ExtractionMode }
): Promise<{
  dropped: boolean;
  dropAmount: number;
  discountPercent: number;
  duplicateAlert: boolean;
  emailStatus?: string;
  whatsappStatus?: string;
}> {
  const newPrice = Math.max(0, Math.min(SCHEMA_LIMITS.priceMax, Math.round(newPriceRaw * 100) / 100));
  const previousPrice = product.currentPrice;
  const { diff, dropAmount, percent, isDrop, isIncrease } = calculatePriceChange(previousPrice, newPrice);
  const lowestPrice = Math.min(product.lowestPrice, newPrice);
  const highestPrice = Math.max(product.highestPrice, newPrice);

  let nextStatus: ProductStatus = 'active';
  if (product.status === 'paused') {
    nextStatus = 'paused';
  } else if (product.targetPrice > 0 && newPrice <= product.targetPrice) {
    nextStatus = 'target_reached';
  } else if (isDrop) {
    nextStatus = 'price_drop';
  } else if (isIncrease) {
    nextStatus = 'price_increase';
  } else if ((options?.extractionMode ?? product.extractionMode) === 'manual') {
    nextStatus = 'manual_only';
  }

  const productRef = doc(db, 'products', product.id);
  const historyRef = doc(collection(db, 'products', product.id, 'priceHistory'));

  const updateFields: Record<string, unknown> = {
    previousPrice,
    currentPrice: newPrice,
    lowestPrice,
    highestPrice,
    status: nextStatus,
    extractionMode: options?.extractionMode ?? product.extractionMode,
    lastCheckedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (options?.note) {
    updateFields.lastExtractionNote = options.note.slice(0, SCHEMA_LIMITS.extractionNoteMax);
  }
  if (options?.imageUrl && (/^https?:\/\//i.test(options.imageUrl) || options.imageUrl.startsWith('/src/assets/images/'))) {
    updateFields.imageUrl = options.imageUrl.slice(0, SCHEMA_LIMITS.urlMax);
  }
  if (options?.name && options.name.trim().length >= 2) {
    updateFields.name = options.name.trim().slice(0, SCHEMA_LIMITS.productNameMax);
  }
  if (isDrop) {
    updateFields.lastDropNotifiedPrice = newPrice;
  }

  try {
    const batch = writeBatch(db);
    batch.update(productRef, updateFields);
    batch.set(historyRef, {
      ownerId: uid,
      productId: product.id,
      price: newPrice,
      previousPrice,
      changeAmount: diff,
      changePercent: percent,
      source,
      note: (options?.note || (source === 'manual' ? 'Manual price update' : 'Automatic price check')).slice(
        0,
        SCHEMA_LIMITS.noteMax
      ),
      recordedAt: serverTimestamp()
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }

  if (!isDrop) {
    return { dropped: false, dropAmount: 0, discountPercent: 0, duplicateAlert: false };
  }

  // Strictly deduplicated notification creation
  const dedupeKey = buildDedupeKey(product.id, previousPrice, newPrice);
  const notifRef = doc(db, 'notifications', dedupeKey);

  let alreadyExists = false;
  try {
    const existingSnap = await getDoc(notifRef);
    alreadyExists = existingSnap.exists();
  } catch {
    alreadyExists = false;
  }

  if (alreadyExists) {
    return { dropped: true, dropAmount, discountPercent: percent, duplicateAlert: true };
  }

  const sendEmail = Boolean(settings?.emailAlertsEnabled && settings?.email);
  const sendWhatsapp = Boolean(settings?.whatsappAlertsEnabled && settings?.whatsappNumber);
  const channels: ('web' | 'email' | 'whatsapp')[] = ['web'];
  if (sendEmail) channels.push('email');
  if (sendWhatsapp) channels.push('whatsapp');

  const dispatchRes = await dispatchExternalAlertApi({
    dedupeKey,
    productName: product.name,
    productUrl: product.url,
    previousPrice,
    currentPrice: newPrice,
    dropAmount,
    discountPercent: percent,
    currency: product.currency,
    recipientEmail: settings?.email,
    whatsappNumber: settings?.whatsappNumber,
    sendEmail,
    sendWhatsapp
  });

  const title = `Price drop on ${product.name.slice(0, 120)} (${percent}% off)`;
  const message = formatAlertMessage(
    product.name,
    previousPrice,
    newPrice,
    dropAmount,
    percent,
    product.currency
  );

  try {
    await setDoc(notifRef, {
      ownerId: uid,
      productId: product.id,
      productName: product.name.slice(0, SCHEMA_LIMITS.productNameMax),
      productUrl: product.url.slice(0, SCHEMA_LIMITS.urlMax),
      platform: product.platform,
      ...(product.imageUrl ? { imageUrl: product.imageUrl.slice(0, SCHEMA_LIMITS.urlMax) } : {}),
      previousPrice,
      currentPrice: newPrice,
      targetPrice: product.targetPrice,
      dropAmount,
      discountPercent: percent,
      title: title.slice(0, 160),
      message: message.slice(0, 800),
      dedupeKey,
      channels,
      emailStatus: dispatchRes.emailStatus,
      whatsappStatus: dispatchRes.whatsappStatus,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${dedupeKey}`);
  }

  return {
    dropped: true,
    dropAmount,
    discountPercent: percent,
    duplicateAlert: false,
    emailStatus: dispatchRes.emailStatus,
    whatsappStatus: dispatchRes.whatsappStatus
  };
}

export async function updateProductPreferences(
  productId: string,
  updates: {
    name: string;
    targetPrice: number;
    category?: string;
    checkIntervalMinutes: number;
    status: ProductStatus;
    extractionMode: ExtractionMode;
  }
): Promise<void> {
  const ref = doc(db, 'products', productId);
  try {
    await updateDoc(ref, {
      name: updates.name.trim().slice(0, SCHEMA_LIMITS.productNameMax),
      targetPrice: Math.max(0, Math.min(SCHEMA_LIMITS.priceMax, Math.round(updates.targetPrice * 100) / 100)),
      category: (updates.category || '').trim().slice(0, SCHEMA_LIMITS.categoryMax),
      checkIntervalMinutes: Math.max(
        SCHEMA_LIMITS.intervalMin,
        Math.min(SCHEMA_LIMITS.intervalMax, Math.round(updates.checkIntervalMinutes || 60))
      ),
      status: updates.status,
      extractionMode: updates.extractionMode,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function deleteTrackedProduct(uid: string, productId: string): Promise<void> {
  try {
    const historyQuery = query(
      collection(db, 'products', productId, 'priceHistory'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const historySnap = await getDocs(historyQuery);
    const batch = writeBatch(db);
    historySnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'products', productId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

// ---------------- Price History ----------------

export async function loadPriceHistory(uid: string, productId: string): Promise<PriceHistoryEntry[]> {
  try {
    const q = query(
      collection(db, 'products', productId, 'priceHistory'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PriceHistoryEntry, 'id'>) }))
      .sort((a, b) => (a.recordedAt?.toMillis?.() ?? 0) - (b.recordedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `products/${productId}/priceHistory`);
  }
}

// ---------------- Notifications ----------------

export async function loadNotifications(uid: string): Promise<PriceNotification[]> {
  try {
    const q = query(collection(db, 'notifications'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PriceNotification, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string, read: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notificationId}`);
  }
}

export async function saveContactMessage(
  uid: string,
  payload: { name: string; email: string; subject: string; message: string }
): Promise<void> {
  try {
    await addDoc(collection(db, 'contactMessages'), {
      ownerId: uid,
      name: payload.name.trim().slice(0, 100),
      email: payload.email.trim().slice(0, 200),
      subject: payload.subject.trim().slice(0, 140),
      message: payload.message.trim().slice(0, 2000),
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'contactMessages');
  }
}
