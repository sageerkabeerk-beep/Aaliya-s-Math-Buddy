import { Account, Client, ID, OAuthProvider, Permission, Role, Storage, type UploadProgress } from 'appwrite';

const DEFAULT_ENDPOINT = 'https://fra.cloud.appwrite.io/v1';
const DEFAULT_PROJECT_ID = '6b2823c300390f9d9c9b';

const endpoint =
  (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined)?.trim() || DEFAULT_ENDPOINT;
const projectId =
  (import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined)?.trim() || DEFAULT_PROJECT_ID;

export const isAppwriteClientConfigured = Boolean(endpoint && projectId);

const client = new Client().setEndpoint(endpoint).setProject(projectId);

let pingPromise: Promise<unknown> | null = null;
export function pingAppwrite(): Promise<unknown> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!pingPromise) {
    pingPromise = client.ping().catch(() => null);
  }
  return pingPromise;
}

export { client };
export const appwriteClient = client;
export const account = new Account(client);
export const storage = new Storage(client);

export async function uploadTextbookFileDirect(params: {
  file: File;
  bucketId: string;
  onProgress?: (percent: number) => void;
}) {
  const { file, bucketId, onProgress } = params;
  return storage.createFile({
    bucketId,
    fileId: ID.unique(),
    file,
    permissions: [Permission.read(Role.users())],
    onProgress: (progress: UploadProgress) => {
      if (onProgress && typeof progress.progress === 'number') {
        onProgress(Math.round(progress.progress));
      }
    },
  });
}

// In-memory short-lived JWT cache (never stored in localStorage/sessionStorage)
let cachedJwt: { token: string; expiresAt: number } | null = null;

export function clearCachedJwt() {
  cachedJwt = null;
}

export async function getCurrentAppwriteUser() {
  if (!isAppwriteClientConfigured) return null;
  try {
    return await account.get();
  } catch {
    clearCachedJwt();
    return null;
  }
}

export async function signInWithEmail(email: string, password: string) {
  clearCachedJwt();
  await account.createEmailPasswordSession({
    email: email.trim(),
    password,
  });
  return account.get();
}

export async function signUpWithEmail(email: string, password: string, name: string) {
  clearCachedJwt();
  const trimmedName = name.trim();
  await account.create({
    userId: ID.unique(),
    email: email.trim(),
    password,
    ...(trimmedName ? { name: trimmedName } : {}),
  });
  await account.createEmailPasswordSession({
    email: email.trim(),
    password,
  });
  return account.get();
}

export async function sendPasswordRecovery(email: string) {
  const url = `${window.location.origin}/`;
  return account.createRecovery({
    email: email.trim(),
    url,
  });
}

export async function completePasswordRecovery(
  userId: string,
  secret: string,
  password: string,
) {
  return account.updateRecovery({
    userId,
    secret,
    password,
  });
}

export async function changeMyPassword(newPassword: string, oldPassword?: string) {
  return account.updatePassword({
    password: newPassword,
    ...(oldPassword ? { oldPassword } : {}),
  });
}

export function signInWithGoogleOAuth() {
  const success = `${window.location.origin}/`;
  const failure = `${window.location.origin}/?authError=oauth`;
  account.createOAuth2Session({
    provider: OAuthProvider.Google,
    success,
    failure,
  });
}

export async function logOut() {
  clearCachedJwt();
  try {
    await account.deleteSession({ sessionId: 'current' });
  } catch {
    // Session may already be expired
  }
}

async function getBearerJwt(): Promise<string> {
  if (!isAppwriteClientConfigured) {
    throw new Error('Appwrite client environment variables are not configured yet.');
  }
  const now = Date.now();
  if (cachedJwt && cachedJwt.expiresAt > now + 30_000) {
    return cachedJwt.token;
  }
  const res = await account.createJWT();
  // Appwrite JWTs are valid for 15 minutes; cache safely for 10 minutes in memory
  cachedJwt = { token: res.jwt, expiresAt: now + 10 * 60 * 1000 };
  return res.jwt;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const jwt = await getBearerJwt();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${jwt}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
