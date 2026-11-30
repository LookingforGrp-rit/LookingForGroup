import type { AuthenticatedRequest } from '@looking-for-group/shared';
import { Router, type Request, type Response, type NextFunction } from 'express';
import getGalleryImageController from '#controllers/me/gallery/get-images.ts';
import getGalleryVideoController from '#controllers/me/gallery/get-videos.ts';
import { getBanDetail } from '#controllers/users/blacklist/get-ban-detail.ts';
import { createUser } from '#controllers/users/create-user.ts';
import { getProjectsFollowing } from '#controllers/users/followings/get-proj-following.ts';
import { getUserFollowers } from '#controllers/users/followings/get-user-followers.ts';
import { getUserFollowing } from '#controllers/users/followings/get-user-following.ts';
import { getAllUsers } from '#controllers/users/get-all.ts';
import { getUserByEmail } from '#controllers/users/get-user/get-by-email.ts';
import { getUserByGoogleId } from '#controllers/users/get-user/get-by-google-id.ts';
import { getUserById } from '#controllers/users/get-user/get-by-id.ts';
import { getUserByUsername } from '#controllers/users/get-user/get-by-username.ts';
import { getOtherUserProjects } from '#controllers/users/get-user-proj.ts';
import requiresModerator from '#middleware/authorization/requires-mod.ts';
import injectCurrentUser from '#middleware/inject-current-user.ts';
import { hidePrivateProfile } from '#middleware/privacy/hide-private-profile.ts';
import { getBlacklistedUsers } from '../controllers/users/blacklist/get-blacklisted-users.ts';
import requiresLogin from '../middleware/authorization/requires-login.ts';
import { userExistsAt } from '../middleware/validators/user-exists-at.ts';

const router = Router();

export const authenticated = (
  controller: (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ) => void | Promise<void>,
) =>
  controller as unknown as (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => void | Promise<void>;

//Gets users
router.get('/all/:method', getAllUsers);

//Creates a new user
router.post('/', createUser);

//Gets user by username
router.get('/search-username/:username', getUserByUsername);

// Gets user by email
router.get('/search-email/:email', getUserByEmail);

//Gets user by google id
router.get('/search-google/:id', getUserByGoogleId);

//#region Blacklist routes
//Gets users on the blacklist
router.get(
  '/blacklist',
  requiresLogin,
  injectCurrentUser,
  authenticated(requiresModerator),
  getBlacklistedUsers,
);

//Gets
router.get(
  '/blacklist/:id',
  requiresLogin,
  injectCurrentUser,
  authenticated(requiresModerator),
  getBanDetail,
);
//#endregion

//#region id routes
//Gets user by id
router.get('/:id', getUserById);
//#endregion

//#region Sub id routes (/:id/...)
//Everything below that lists things belonging to a user gives an empty result when the user's
//account is private, unless the person asking is that user or a moderator (hidePrivateProfile)

//Gets another user's projects
router.get('/:id/projects/', hidePrivateProfile('id', []), getOtherUserProjects);

//Gets a user's gallery images and videos. Public, so people who aren't logged in can look at profiles
router.get(
  '/:userId/gallery/images',
  userExistsAt('path', 'userId'),
  hidePrivateProfile('userId', []),
  getGalleryImageController,
);

router.get(
  '/:userId/gallery/videos',
  userExistsAt('path', 'userId'),
  hidePrivateProfile('userId', []),
  getGalleryVideoController,
);

//Gets projects user is following
router.get(
  '/:id/followings/projects',
  userExistsAt('path', 'id'),
  requiresLogin,
  hidePrivateProfile('id', { projects: [], count: 0, apiUrl: '' }),
  getProjectsFollowing,
);

//Gets users user is following
router.get(
  '/:id/followings/people',
  userExistsAt('path', 'id'),
  requiresLogin,
  hidePrivateProfile('id', { users: [], count: 0, apiUrl: '' }),
  getUserFollowing,
);

//Gets users that follow this user
router.get(
  '/:id/followers',
  userExistsAt('path', 'id'),
  requiresLogin,
  hidePrivateProfile('id', { users: [], count: 0, apiUrl: '' }),
  getUserFollowers,
);
//#endregion

export default router;
