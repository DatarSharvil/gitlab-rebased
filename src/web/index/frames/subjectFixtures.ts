import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';

type UserInfo = z.infer<typeof userInfoSchema>;

const AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23fc6d26'/%3E%3Ccircle cx='32' cy='26' r='12' fill='%23fff'/%3E%3Crect x='14' y='42' width='36' height='22' rx='11' fill='%23fff'/%3E%3C/svg%3E";

const subject = (overrides: Partial<UserInfo> = {}): UserInfo => ({
  id: '1',
  username: 'rebased-demo',
  name: 'Rebased Demo',
  avatarUrl: AVATAR,
  webUrl: 'https://gitlab.example/rebased-demo',
  joinedAt: '2019-04-02T09:00:00Z',
  bio: '',
  ...overrides,
});

export const SUBJECTS = {
  typical: subject(),
  noAvatar: subject({ avatarUrl: null }),
  longName: subject({ name: 'Maximiliana Alexandrovna Konstantinopoulou-Wetherington' }),
};
