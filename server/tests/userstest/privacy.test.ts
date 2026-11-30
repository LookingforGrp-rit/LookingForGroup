import type { UserDetail } from '@looking-for-group/shared';
import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '#config/prisma.ts';
import { getUserById } from '#controllers/users/get-user/get-by-id.ts';
import { hidePrivateProfile } from '#middleware/privacy/hide-private-profile.ts';
import { getUserByIdService } from '#services/users/get-user/get-by-id.ts';
import {
  canViewPrivateProfile,
  getViewer,
  redactPrivateUser,
  type Viewer,
} from '#services/users/privacy.ts';

/* eslint-disable @typescript-eslint/unbound-method */

// The environment the code believes it is running in. Production is the default.
const config = vi.hoisted(() => ({ env: 'production' }));

vi.mock('#config/env.ts', () => ({ default: config }));

vi.mock('#config/prisma.ts', () => ({
  default: {
    users: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('#services/users/get-user/get-by-id.ts', () => ({
  getUserByIdService: vi.fn(),
}));

const OWNER = 7;
const owner: Viewer = { userId: OWNER, accessLevel: 'User' };
const stranger: Viewer = { userId: 8, accessLevel: 'User' };
const moderator: Viewer = { userId: 9, accessLevel: 'Moderator' };
const administrator: Viewer = { userId: 10, accessLevel: 'Administrator' };

// A private account with something in every part of the profile
const fullProfile = (): UserDetail =>
  ({
    userId: OWNER,
    username: 'tja',
    firstName: 'Tyler',
    lastName: 'Arroyo',
    profileImage: 'me.webp',
    headline: 'Hello',
    pronouns: 'he/him',
    title: 'Back-End Developer',
    location: 'RIT',
    bio: 'Some bio',
    ritStatus: 'FifthYear',
    privacy: 'private',
    majors: [{ majorId: 1, label: 'Game Design' }],
    developer: true,
    designer: true,
    displayPhone: true,
    phoneNumber: '555-0100',
    skills: [{ skillId: 1, label: 'React' }],
    socials: [{ id: 1, url: 'https://x.com/tja' }],
    projects: [{ project: { projectId: 3 } }],
    followers: {
      users: [{ user: { userId: 8 } }, { user: { userId: 11 } }],
      count: 2,
      apiUrl: '/api/users/7/followers',
    },
    following: {
      usersFollowing: { users: [{ user: { userId: 12 } }], count: 1, apiUrl: '/a' },
      projectsFollowing: { projects: [{ project: { projectId: 4 } }], count: 1, apiUrl: '/b' },
    },
  }) as unknown as UserDetail;

const makeReq = (over: { params?: object; query?: object; session?: object } = {}) =>
  ({ params: {}, query: {}, session: {}, ...over }) as unknown as Request;

const makeRes = () => {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  return { res: { status } as unknown as Response, status, json };
};

// The database knows these users
const knownUsers = (users: Record<string, object | null>) => {
  const find = (args: { where: { googleId?: string; userId?: number } }) => {
    const key = args.where.googleId ?? args.where.userId;
    return Promise.resolve(users[String(key)] ?? null);
  };
  vi.mocked(prisma.users.findUnique).mockImplementation(find as never);
};

describe('privacy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.env = 'production';
  });

  describe('canViewPrivateProfile', () => {
    it.each([
      ['the owner', owner, true],
      ['a moderator', moderator, true],
      ['an administrator', administrator, true],
      ['another user', stranger, false],
      ['a visitor who is not logged in', null, false],
    ])('%s: %s', (_who, viewer, allowed) => {
      expect(canViewPrivateProfile(viewer, OWNER)).toBe(allowed);
    });
  });

  describe('redactPrivateUser', () => {
    it('keeps what the profile header shows', () => {
      const result = redactPrivateUser(fullProfile(), stranger);

      expect(result).toMatchObject({
        userId: OWNER,
        username: 'tja',
        firstName: 'Tyler',
        lastName: 'Arroyo',
        profileImage: 'me.webp',
        headline: 'Hello',
        pronouns: 'he/him',
        title: 'Back-End Developer',
        location: 'RIT',
        bio: 'Some bio',
        ritStatus: 'FifthYear',
        privacy: 'private',
        majors: [{ majorId: 1, label: 'Game Design' }],
      });
    });

    it('removes contact details, skills, socials and projects', () => {
      const result = redactPrivateUser(fullProfile(), stranger);

      expect(result.phoneNumber).toBeUndefined();
      expect(result.displayPhone).toBe(false);
      expect(result.skills).toStrictEqual([]);
      expect(result.socials).toStrictEqual([]);
      expect(result.projects).toStrictEqual([]);
      expect(result.developer).toBe(false);
      expect(result.designer).toBe(false);
    });

    it('removes who the account follows', () => {
      const { following } = redactPrivateUser(fullProfile(), stranger);

      expect(following.usersFollowing.users).toStrictEqual([]);
      expect(following.usersFollowing.count).toBe(0);
      expect(following.projectsFollowing.projects).toStrictEqual([]);
      expect(following.projectsFollowing.count).toBe(0);
    });

    it("keeps only the viewer's own follow, so the page can still tell if they follow", () => {
      const { followers } = redactPrivateUser(fullProfile(), stranger);

      expect(followers.users).toStrictEqual([{ user: { userId: 8 } }]);
    });

    it('shows no followers to a visitor', () => {
      const { followers } = redactPrivateUser(fullProfile(), null);

      expect(followers.users).toStrictEqual([]);
      expect(followers.count).toBe(0);
    });

    it('does not change the profile it was given', () => {
      const original = fullProfile();
      redactPrivateUser(original, stranger);

      expect(original).toStrictEqual(fullProfile());
    });
  });

  describe('getViewer', () => {
    it('finds the logged-in user from the session', async () => {
      knownUsers({ 'google-1': { userId: 8, accessLevel: 'User' } });

      const viewer = await getViewer(makeReq({ session: { gid: 'google-1' } }));

      expect(viewer).toStrictEqual({ userId: 8, accessLevel: 'User' });
      expect(prisma.users.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { googleId: 'google-1' } }),
      );
    });

    it('is nobody for a visitor with no session', async () => {
      expect(await getViewer(makeReq())).toBeNull();
      expect(prisma.users.findUnique).not.toHaveBeenCalled();
    });

    it('is nobody when the session belongs to no user', async () => {
      knownUsers({});

      expect(await getViewer(makeReq({ session: { gid: 'gone' } }))).toBeNull();
    });

    it('ignores ?devId in production, so nobody can pretend to be another user', async () => {
      knownUsers({ 'google-1': { userId: 8, accessLevel: 'User' }, '9': moderator });

      const viewer = await getViewer(
        makeReq({ query: { devId: '9' }, session: { gid: 'google-1' } }),
      );

      expect(viewer).toStrictEqual({ userId: 8, accessLevel: 'User' });
    });

    it('honors ?devId in development, like the login-only routes do', async () => {
      config.env = 'development';
      knownUsers({ '9': moderator });

      const viewer = await getViewer(makeReq({ query: { devId: '9' } }));

      expect(viewer).toStrictEqual(moderator);
    });

    it('treats the request as a visitor if the database fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(prisma.users.findUnique).mockRejectedValue(new Error('db down'));

      expect(await getViewer(makeReq({ session: { gid: 'google-1' } }))).toBeNull();
    });
  });

  describe('hidePrivateProfile', () => {
    const run = async (req: Request) => {
      const { res, status, json } = makeRes();
      const next = vi.fn() as unknown as NextFunction;
      await hidePrivateProfile('id', [])(req, res, next);
      return { status, json, next };
    };
    const asking = (gid?: string) =>
      makeReq({ params: { id: String(OWNER) }, session: gid ? { gid } : {} });

    it('lets everyone see a public account', async () => {
      knownUsers({ [String(OWNER)]: { privacy: 'public' } });

      const { next, status } = await run(asking());

      expect(next).toHaveBeenCalled();
      expect(status).not.toHaveBeenCalled();
    });

    it('answers a visitor with an empty result for a private account', async () => {
      knownUsers({ [String(OWNER)]: { privacy: 'private' } });

      const { next, status, json } = await run(asking());

      expect(next).not.toHaveBeenCalled();
      expect(status).toHaveBeenCalledWith(200);
      expect(json).toHaveBeenCalledWith({ status: 200, error: null, data: [] });
    });

    it('answers another user the same way', async () => {
      knownUsers({
        [String(OWNER)]: { privacy: 'private' },
        'google-8': { userId: 8, accessLevel: 'User' },
      });

      const { next, json } = await run(asking('google-8'));

      expect(next).not.toHaveBeenCalled();
      expect(json).toHaveBeenCalledWith({ status: 200, error: null, data: [] });
    });

    it('lets the owner through', async () => {
      knownUsers({
        [String(OWNER)]: { privacy: 'private' },
        'google-7': { userId: OWNER, accessLevel: 'User' },
      });

      const { next, status } = await run(asking('google-7'));

      expect(next).toHaveBeenCalled();
      expect(status).not.toHaveBeenCalled();
    });

    it('lets a moderator through', async () => {
      knownUsers({
        [String(OWNER)]: { privacy: 'private' },
        'google-9': { userId: 9, accessLevel: 'Moderator' },
      });

      const { next } = await run(asking('google-9'));

      expect(next).toHaveBeenCalled();
    });

    it('leaves a missing user to the route to report', async () => {
      knownUsers({});

      const { next } = await run(asking());

      expect(next).toHaveBeenCalled();
    });

    it('leaves a bad id to the route to reject', async () => {
      const { next } = await run(makeReq({ params: { id: 'abc' } }));

      expect(next).toHaveBeenCalled();
      expect(prisma.users.findUnique).not.toHaveBeenCalled();
    });

    it('shows nothing if it cannot tell whether the account is private', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(prisma.users.findUnique).mockRejectedValue(new Error('db down'));

      const { next, status } = await run(asking());

      expect(next).not.toHaveBeenCalled();
      expect(status).toHaveBeenCalledWith(500);
    });

    it('sends back the empty shape it was given', async () => {
      knownUsers({ [String(OWNER)]: { privacy: 'private' } });
      const { res, json } = makeRes();

      await hidePrivateProfile('id', { users: [], count: 0, apiUrl: '' })(asking(), res, vi.fn());

      expect(json).toHaveBeenCalledWith({
        status: 200,
        error: null,
        data: { users: [], count: 0, apiUrl: '' },
      });
    });
  });

  describe('GET api/users/:id', () => {
    const get = async (req: Request) => {
      const { res, status, json } = makeRes();
      await getUserById(req, res);
      return { status, json, sent: json.mock.calls[0]?.[0] as { data: UserDetail } | undefined };
    };
    const forUser = (gid?: string) =>
      makeReq({ params: { id: String(OWNER) }, session: gid ? { gid } : {} });

    it('gives a visitor only the header of a private account', async () => {
      vi.mocked(getUserByIdService).mockResolvedValue(fullProfile());

      const { sent } = await get(forUser());

      expect(sent?.data.firstName).toBe('Tyler');
      expect(sent?.data.privacy).toBe('private');
      expect(sent?.data.skills).toStrictEqual([]);
      expect(sent?.data.socials).toStrictEqual([]);
      expect(sent?.data.projects).toStrictEqual([]);
      expect(sent?.data.phoneNumber).toBeUndefined();
    });

    it('gives the owner the whole profile', async () => {
      vi.mocked(getUserByIdService).mockResolvedValue(fullProfile());
      knownUsers({ 'google-7': { userId: OWNER, accessLevel: 'User' } });

      const { sent } = await get(forUser('google-7'));

      expect(sent?.data).toStrictEqual(fullProfile());
    });

    it('gives a moderator the whole profile', async () => {
      vi.mocked(getUserByIdService).mockResolvedValue(fullProfile());
      knownUsers({ 'google-9': { userId: 9, accessLevel: 'Moderator' } });

      const { sent } = await get(forUser('google-9'));

      expect(sent?.data).toStrictEqual(fullProfile());
    });

    it('gives everyone the whole profile of a public account', async () => {
      vi.mocked(getUserByIdService).mockResolvedValue({ ...fullProfile(), privacy: 'public' });

      const { sent } = await get(forUser());

      expect(sent?.data.skills).toHaveLength(1);
      expect(sent?.data.phoneNumber).toBe('555-0100');
    });

    it('still reports a missing user', async () => {
      vi.mocked(getUserByIdService).mockResolvedValue('NOT_FOUND');

      const { status } = await get(forUser());

      expect(status).toHaveBeenCalledWith(404);
    });
  });
});
