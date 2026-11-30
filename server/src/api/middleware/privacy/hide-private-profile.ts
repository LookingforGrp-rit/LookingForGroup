import type { ApiResponse } from '@looking-for-group/shared';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import prisma from '#config/prisma.ts';
import { canViewPrivateProfile, getViewer } from '#services/users/privacy.ts';

/**
 * For routes that list things belonging to the user in the path (their projects, gallery,
 * followings). If that account is private and the person asking is not the owner or a
 * moderator, the request is answered with an empty result instead of the real data, in the same
 * shape the route normally returns. Public accounts, owners and moderators pass through.
 *
 * Put it after the check that the user exists.
 *
 * @param key - name of the path parameter holding the user id
 * @param emptyData - what to send back instead of the real data (e.g. [] for a list)
 * @returns the middleware
 */
export const hidePrivateProfile = (key: string, emptyData: unknown): RequestHandler => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const userId = parseInt(req.params[key] as string);

    //a bad id is for the route's own checks to reject
    if (isNaN(userId)) {
      next();
      return;
    }

    try {
      const target = await prisma.users.findUnique({
        where: { userId },
        select: { privacy: true },
      });

      if (target?.privacy !== 'private') {
        next();
        return;
      }

      const viewer = await getViewer(req);

      if (canViewPrivateProfile(viewer, userId)) {
        next();
        return;
      }

      const resBody: ApiResponse = {
        status: 200,
        error: null,
        data: emptyData,
      };
      res.status(200).json(resBody);
    } catch (e) {
      //if we can't tell whether the account is private, don't risk showing it
      console.error('Error in hidePrivateProfile:', e);
      const resBody: ApiResponse = {
        status: 500,
        error: 'Internal Server Error',
        data: null,
      };
      res.status(500).json(resBody);
    }
  };
};
