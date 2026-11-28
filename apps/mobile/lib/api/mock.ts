import type { Profile, Team } from '@teamforge/shared';
import type { MobileApi } from './types';

const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
const newCode = () => Math.random().toString(36).slice(2, 10).toUpperCase();
const in15min = () => new Date(Date.now() + 15 * 60 * 1000).toISOString();

const slots = (m: number[], a: number[], e: number[]) =>
  [0, 1, 2, 3, 4, 5, 6].map((d) => [!!m[d], !!a[d], !!e[d]]);

const profile: Profile = {
  id: 'me',
  fullName: 'Aniket Oreo',
  college: 'IT · 3rd year',
  bio: 'Mobile developer. React Native + Expo.',
  avatarUrl: null,
  skills: [
    { name: 'React Native', level: 4 },
    { name: 'React', level: 4 },
    { name: 'Pitching', level: 3 },
    { name: 'Figma', level: 2 },
  ],
  availability: slots([0, 0, 0, 0, 0, 1, 1], [0, 1, 0, 0, 0, 1, 1], [1, 1, 1, 1, 0, 1, 0]),
  teamCount: 2,
};

let team: Team = {
  id: 'team-ledgerly',
  name: 'Team Ledgerly',
  projectTitle: 'Ledgerly: UPI budgeting app',
  domain: 'Fintech',
  joinCode: newCode(),
  joinCodeExpiresAt: in15min(),
  rolesNeeded: 4,
  members: [
    { userId: 'me', fullName: 'Aniket (you)', role: 'Pitch + product', status: 'owner' },
    { userId: 'u-priya', fullName: 'Priya Sharma', role: 'Frontend', status: 'joined' },
    { userId: 'u-arjun', fullName: 'Arjun Mehta', role: 'Backend', status: 'invited' },
    { userId: null, fullName: 'Open role', role: 'UI/UX designer', status: 'open' },
  ],
};

export const mockApi: MobileApi = {
  async getMyProfile() {
    await wait();
    return profile;
  },
  async getMyTeam() {
    await wait();
    return team;
  },
  async refreshJoinCode() {
    await wait(200);
    team = { ...team, joinCode: newCode(), joinCodeExpiresAt: in15min() };
    return { code: team.joinCode!, expiresAt: team.joinCodeExpiresAt! };
  },
  async joinTeam(code) {
    await wait(500);
    if (code.trim().length < 4) throw new Error('That code is not valid. Ask the team for a new one.');
    return team.id;
  },
  async savePushToken() {
    await wait(100);
  },
};
