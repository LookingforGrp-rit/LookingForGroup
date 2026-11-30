import type { ApiResponse } from '@looking-for-group/shared';
import type { Request, Response } from 'express';
import { getUserByIdService } from '#services/users/get-user/get-by-id.ts';
import { canViewPrivateProfile, getViewer, redactPrivateUser } from '#services/users/privacy.ts';

//GET api/users/{id}
//get user by id
//A private account only gives out its header information, except to its owner and moderators
export const getUserById = async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id as string);

  const result = await getUserByIdService(id);

  if (result === 'INTERNAL_ERROR') {
    const resBody: ApiResponse = {
      status: 500,
      error: 'Internal Server Error',
      data: null,
    };
    res.status(500).json(resBody);
    return;
  }

  if (result === 'NOT_FOUND') {
    const resBody: ApiResponse = {
      status: 404,
      error: 'User not found',
      data: null,
    };
    res.status(404).json(resBody);
    return;
  }

  let user = result;

  if (user.privacy === 'private') {
    const viewer = await getViewer(req);

    if (!canViewPrivateProfile(viewer, user.userId)) {
      user = redactPrivateUser(user, viewer);
    }
  }

  const resBody: ApiResponse<typeof user> = {
    status: 200,
    error: null,
    data: user,
  };
  res.status(200).json(resBody);
};
