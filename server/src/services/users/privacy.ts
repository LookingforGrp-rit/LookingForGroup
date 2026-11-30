import type { UserDetail } from '@looking-for-group/shared';
import type { UserAccessLevel } from '@looking-for-group/shared/types.d.ts';
import type { Request } from 'express';
import envConfig from '#config/env.ts';
import prisma from '#config/prisma.ts';

//Who is making a request. Visitors who are not logged in have no viewer (null)
export interface Viewer {
  userId: number;
  accessLevel: UserAccessLevel;
}

/**
 * Works out who is making a request on a route that does not require a login. Reads the session
 * the same way the login-only routes do (and honors ?devId in development and test, like they
 * do). If anything goes wrong the request is treated as coming from a visitor, so a private
 * account stays hidden.
 *
 * @param req - the request
 * @returns the logged-in user, or null for a visitor
 */
export const getViewer = async (req: Request): Promise<Viewer | null> => {
  try {
    if (envConfig.env === 'development' || envConfig.env === 'test') {
      const devId = Number.parseInt(req.query.devId as string);

      if (!Number.isNaN(devId)) {
        return await prisma.users.findUnique({
          where: { userId: devId },
          select: { userId: true, accessLevel: true },
        });
      }
    }

    const googleId = req.session.gid;
    if (!googleId) return null;

    return await prisma.users.findUnique({
      where: { googleId },
      select: { userId: true, accessLevel: true },
    });
  } catch (e) {
    console.error('Error in getViewer:', e);
    return null;
  }
};

/**
 * Whether someone may see everything on a private account: the account's owner, and
 * moderators and administrators (so they can do their job).
 *
 * @param viewer - who is asking (null for a visitor)
 * @param ownerId - the user id of the private account
 * @returns true if the viewer may see the whole profile
 */
export const canViewPrivateProfile = (viewer: Viewer | null, ownerId: number): boolean =>
  viewer !== null && (viewer.userId === ownerId || viewer.accessLevel !== 'User');

/**
 * What everyone else gets of a private account: only what the profile header shows (name,
 * photo, headline, pronouns, title, majors and so on). Contact details, skills, socials,
 * projects and who follows or is followed are removed. The one follower entry kept is the
 * viewer's own, so the page can still tell whether they follow this person.
 *
 * @param user - the full profile
 * @param viewer - who is asking (null for a visitor)
 * @returns a copy of the profile without anything beyond the header
 */
export const redactPrivateUser = (user: UserDetail, viewer: Viewer | null): UserDetail => {
  const redacted: UserDetail = {
    ...user,
    developer: false,
    designer: false,
    displayPhone: false,
    skills: [],
    socials: [],
    projects: [],
    followers: {
      ...user.followers,
      users: user.followers.users.filter(
        (follower) => viewer !== null && follower.user.userId === viewer.userId,
      ),
      count: 0,
    },
    following: {
      usersFollowing: { ...user.following.usersFollowing, users: [], count: 0 },
      projectsFollowing: { ...user.following.projectsFollowing, projects: [], count: 0 },
    },
  };

  delete redacted.phoneNumber;
  return redacted;
};
