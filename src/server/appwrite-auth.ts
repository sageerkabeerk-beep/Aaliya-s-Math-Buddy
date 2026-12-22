import type { NextFunction, Request, Response } from 'express';
import { Account, ID, Query } from 'node-appwrite';
import type { AppUser, UserRole } from '../types.ts';
import {
  COLLECTIONS,
  createUserAppwriteClient,
  getAdminAppwrite,
  isAppwriteConfigured,
  recordAppwriteConfigIssue,
} from './appwrite.ts';

export interface AuthRequest extends Request {
  appUser?: AppUser;
  studentProfileId?: string | null;
}

async function syncUserFromAppwrite(accountUser: {
  $id: string;
  email: string;
  name?: string;
}): Promise<{ user: AppUser; studentProfileId: string | null }> {
  const { tablesDB, databaseId } = getAdminAppwrite();
  const uid = accountUser.$id;
  const email = (accountUser.email ?? '').trim().toLowerCase();
  const displayName =
    accountUser.name?.trim() || email.split('@')[0] || 'Aaliya';
  const configuredSuperAdmin = (process.env['SUPER_ADMIN_EMAIL'] ?? '')
    .trim()
    .toLowerCase();

  const existingRes = await tablesDB.listRows(databaseId, COLLECTIONS.users, [
    Query.equal('uid', uid),
    Query.limit(1),
  ]);

  let doc = existingRes.rows[0] as Record<string, unknown> | undefined;

  if (!doc) {
    const adminRes = await tablesDB.listRows(databaseId, COLLECTIONS.users, [
      Query.equal('role', 'super_admin'),
      Query.limit(1),
    ]);
    const assignedRole: UserRole =
      (configuredSuperAdmin && email === configuredSuperAdmin) || adminRes.total === 0
        ? 'super_admin'
        : 'user';

    doc = (await tablesDB.createRow(databaseId, COLLECTIONS.users, uid, {
      uid,
      email: email || `${uid}@account.local`,
      displayName,
      role: assignedRole,
      status: 'active',
      preferredLanguage: 'en',
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    })) as unknown as Record<string, unknown>;
  } else {
    const promote =
      Boolean(configuredSuperAdmin) &&
      email === configuredSuperAdmin &&
      doc['role'] !== 'super_admin';
    if (promote) {
      doc = (await tablesDB.updateRow(
        databaseId,
        COLLECTIONS.users,
        String(doc['$id']),
        {
          lastLoginAt: new Date().toISOString(),
          role: 'super_admin',
        },
      )) as unknown as Record<string, unknown>;
    } else {
      void tablesDB
        .updateRow(databaseId, COLLECTIONS.users, String(doc['$id']), {
          lastLoginAt: new Date().toISOString(),
        })
        .catch(() => {});
    }
  }

  const user: AppUser = {
    id: String(doc['$id']),
    uid: String(doc['uid']),
    email: String(doc['email']),
    displayName: String(doc['displayName']),
    role: (doc['role'] as UserRole) ?? 'user',
    status: (doc['status'] as 'active' | 'suspended') ?? 'active',
    preferredLanguage: String(doc['preferredLanguage'] ?? 'en'),
  };

  // Ensure student profile exists for users and owner
  const profileRes = await tablesDB.listRows(
    databaseId,
    COLLECTIONS.studentProfiles,
    [Query.equal('userId', user.id), Query.limit(1)],
  );

  let studentProfileId: string | null = profileRes.rows[0]?.$id ?? null;
  if (!studentProfileId && (user.role === 'user' || user.role === 'super_admin')) {
    const createdProfile = await tablesDB.createRow(
      databaseId,
      COLLECTIONS.studentProfiles,
      ID.unique(),
      {
        userId: user.id,
        fullName: user.role === 'user' ? displayName : 'Aaliya',
        school: 'The Oxford School, Trivandrum, Kerala',
        grade: 'Grade 5',
        parentUserId: '',
        teacherUserId: '',
        streakDays: 1,
        totalMinutes: 0,
        currentLevel: 1,
        onboardingComplete: false,
        monitoringEnabled: true,
        consentGranted: false,
        weakTopics: JSON.stringify([]),
        strongTopics: JSON.stringify([]),
        updatedAt: new Date().toISOString(),
      },
    );
    studentProfileId = createdProfile.$id;
  }

  return { user, studentProfileId };
}

const AUTH_CACHE_TTL_MS = 9 * 60_000;
const AUTH_CACHE_MAX = 200;
const authCache = new Map<
  string,
  { user: AppUser; studentProfileId: string | null; expiresAt: number }
>();

export function invalidateAuthCache(): void {
  authCache.clear();
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!isAppwriteConfigured()) {
    res.status(503).json({
      error:
        'Appwrite backend is not configured yet. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_DATABASE_ID, and APPWRITE_SERVER_API_KEY.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const jwt = authHeader.slice('Bearer '.length).trim();
  if (!jwt) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  const cached = authCache.get(jwt);
  if (cached && cached.expiresAt > Date.now()) {
    if (cached.user.status === 'suspended') {
      res.status(403).json({
        error: 'This account has been suspended. Please contact the Super Admin.',
      });
      return;
    }
    req.appUser = cached.user;
    req.studentProfileId = cached.studentProfileId;
    next();
    return;
  }

  try {
    const userClient = createUserAppwriteClient(jwt);
    const account = new Account(userClient);
    const verified = await account.get();
    const { user, studentProfileId } = await syncUserFromAppwrite(verified);

    if (authCache.size >= AUTH_CACHE_MAX) {
      const oldestKey = authCache.keys().next().value;
      if (oldestKey) authCache.delete(oldestKey);
    }
    authCache.set(jwt, {
      user,
      studentProfileId,
      expiresAt: Date.now() + AUTH_CACHE_TTL_MS,
    });

    if (user.status === 'suspended') {
      res.status(403).json({
        error: 'This account has been suspended. Please contact the Super Admin.',
      });
      return;
    }

    req.appUser = user;
    req.studentProfileId = studentProfileId;
    next();
  } catch (error) {
    authCache.delete(jwt);
    const setupIssue = recordAppwriteConfigIssue(error);
    if (setupIssue) {
      res.status(503).json({ error: setupIssue });
      return;
    }
    console.error('Appwrite JWT verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired Appwrite session. Please sign in again.' });
  }
};

export function requireRole(...allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.appUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.appUser.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export async function canAccessStudent(appUser: AppUser, targetStudentId: string): Promise<boolean> {
  if (appUser.role === 'super_admin') return true;
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const doc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.studentProfiles,
      targetStudentId,
    )) as unknown as Record<string, unknown>;
    if (appUser.role === 'admin') {
      const assignedTeacher = String(doc['teacherUserId'] ?? '');
      return !assignedTeacher || assignedTeacher === appUser.id;
    }
    if (appUser.role === 'parent') {
      return String(doc['parentUserId'] ?? '') === appUser.id;
    }
    return String(doc['userId'] ?? '') === appUser.id;
  } catch {
    return false;
  }
}
