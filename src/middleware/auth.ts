import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { studentProfiles, users, type UserRole } from '../db/schema.ts';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'active' | 'suspended';
  preferredLanguage: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: DbUser;
  studentProfileId?: number | null;
}

async function syncAuthenticatedUser(decoded: DecodedIdToken): Promise<{
  user: DbUser;
  studentProfileId: number | null;
}> {
  const email = (decoded.email ?? '').trim().toLowerCase();
  const displayName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    email.split('@')[0] ||
    'Aaliya';

  const configuredSuperAdmin = (process.env['SUPER_ADMIN_EMAIL'] ?? '').trim().toLowerCase();

  const existingRows = await db
    .select()
    .from(users)
    .where(eq(users.uid, decoded.uid))
    .limit(1);

  let dbUser = existingRows[0];

  if (!dbUser) {
    // Check whether any super_admin exists yet so the very first authenticated owner claims authority safely.
    const adminCountRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'super_admin'));
    const hasSuperAdmin = (adminCountRows[0]?.count ?? 0) > 0;

    const assignedRole: UserRole =
      (configuredSuperAdmin && email === configuredSuperAdmin) || !hasSuperAdmin
        ? 'super_admin'
        : 'user';

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: email || `${decoded.uid}@account.local`,
        displayName,
        role: assignedRole,
        status: 'active',
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || `${decoded.uid}@account.local`,
          lastLoginAt: new Date(),
        },
      })
      .returning();

    dbUser = inserted[0];
  } else {
    // Update lastLoginAt; promote only if explicitly pinned via server env SUPER_ADMIN_EMAIL.
    const shouldPromoteFromEnv =
      Boolean(configuredSuperAdmin) && email === configuredSuperAdmin && dbUser.role !== 'super_admin';

    const updated = await db
      .update(users)
      .set({
        lastLoginAt: new Date(),
        ...(shouldPromoteFromEnv ? { role: 'super_admin' as UserRole } : {}),
      })
      .where(eq(users.id, dbUser.id))
      .returning();
    dbUser = updated[0] ?? dbUser;
  }

  // Ensure every user has a linked student profile (so Aaliya / owners can immediately try the classroom too).
  const existingProfile = await db
    .select({ id: studentProfiles.id })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, dbUser.id))
    .limit(1);

  let studentProfileId = existingProfile[0]?.id ?? null;
  if (!studentProfileId) {
    const isOwnerOrAaliya = dbUser.role === 'super_admin' || dbUser.role === 'user';
    if (isOwnerOrAaliya) {
      const insertedProfile = await db
        .insert(studentProfiles)
        .values({
          userId: dbUser.id,
          fullName: dbUser.role === 'user' ? displayName : 'Aaliya',
          school: 'The Oxford School, Trivandrum, Kerala',
          grade: 'Grade 5',
          streakDays: 1,
          currentLevel: 1,
          monitoringEnabled: true,
          consentGranted: false,
        })
        .onConflictDoNothing()
        .returning({ id: studentProfiles.id });
      if (insertedProfile[0]) {
        studentProfileId = insertedProfile[0].id;
      } else {
        const refetch = await db
          .select({ id: studentProfiles.id })
          .from(studentProfiles)
          .where(eq(studentProfiles.userId, dbUser.id))
          .limit(1);
        studentProfileId = refetch[0]?.id ?? null;
      }
    }
  }

  return {
    user: {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      displayName: dbUser.displayName,
      role: dbUser.role,
      status: dbUser.status,
      preferredLanguage: dbUser.preferredLanguage,
    },
    studentProfileId,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const { user, studentProfileId } = await syncAuthenticatedUser(decoded);
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended. Please contact the Super Admin.' });
      return;
    }
    req.firebaseUser = decoded;
    req.appUser = user;
    req.studentProfileId = studentProfileId;
    next();
  } catch (error) {
    console.error('Authentication check failed:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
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

export async function canAccessStudent(appUser: DbUser, targetStudentId: number): Promise<boolean> {
  if (appUser.role === 'super_admin' || appUser.role === 'admin') {
    if (appUser.role === 'super_admin') return true;
    const rows = await db
      .select({ teacherUserId: studentProfiles.teacherUserId })
      .from(studentProfiles)
      .where(eq(studentProfiles.id, targetStudentId))
      .limit(1);
    const profile = rows[0];
    if (!profile) return false;
    return profile.teacherUserId === null || profile.teacherUserId === appUser.id;
  }

  const rows = await db
    .select({ userId: studentProfiles.userId, parentUserId: studentProfiles.parentUserId })
    .from(studentProfiles)
    .where(eq(studentProfiles.id, targetStudentId))
    .limit(1);
  const profile = rows[0];
  if (!profile) return false;

  if (appUser.role === 'parent') {
    return profile.parentUserId === appUser.id;
  }
  return profile.userId === appUser.id;
}
