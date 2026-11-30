import type { AuthenticatedRequest } from '@looking-for-group/shared';
import type { Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updateUserInfo } from '#controllers/me/update-info.ts';
import { updateUserInfoService } from '#services/me/update-info.ts';

vi.mock('#services/me/update-info.ts', () => ({
  updateUserInfoService: vi.fn(),
}));

vi.mock('#services/images/upload-image.ts', () => ({
  uploadImageService: vi.fn(),
}));

const update = async (body: object) => {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const req = { body, currentUser: { userId: 7 } } as unknown as AuthenticatedRequest;

  await updateUserInfo(req, { status } as unknown as Response);

  return { status, json };
};

describe('PATCH api/me, the privacy setting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(updateUserInfoService).mockResolvedValue({ userId: 7 } as never);
  });

  it.each(['public', 'private'])('accepts "%s" and saves it', async (privacy) => {
    const { status } = await update({ privacy });

    expect(status).toHaveBeenCalledWith(200);
    expect(updateUserInfoService).toHaveBeenCalledWith(7, expect.objectContaining({ privacy }));
  });

  it.each(['hidden', 'PRIVATE', '', 'true'])(
    'rejects "%s" without saving anything',
    async (privacy) => {
      const { status, json } = await update({ privacy });
      const sent = json.mock.calls[0]?.[0] as { status: number; error: string; data: null };

      expect(status).toHaveBeenCalledWith(400);
      expect(sent.status).toBe(400);
      expect(sent.error).toContain('privacy');
      expect(sent.data).toBeNull();
      expect(updateUserInfoService).not.toHaveBeenCalled();
    },
  );

  it('leaves the setting alone when it is not sent', async () => {
    const { status } = await update({ firstName: 'Tyler' });

    expect(status).toHaveBeenCalledWith(200);
    expect(updateUserInfoService).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ firstName: 'Tyler', privacy: undefined }),
    );
  });
});
