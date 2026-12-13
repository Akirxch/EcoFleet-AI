import type { AuthUser } from '../types/ecofleet';

const AUTH_STORAGE_KEY = 'fleetpulso_auth_v1';

export interface DemoAccount extends AuthUser {
  password: string;
}

export const DEMO_USERS: DemoAccount[] = [
  {
    id: 'MGR-001',
    username: 'manager',
    password: 'fleet1234',
    name: 'ธนพล ศิริวัฒน์',
    role: 'MANAGER',
    company_name: 'บจก. สยามโลจิสติกส์ ฟลีท',
  },
  {
    id: 'DRV-104',
    username: 'drv104',
    password: '1234',
    name: 'สมชาย ใจดี',
    role: 'DRIVER',
    assigned_vehicle_id: '70-1234',
    company_name: 'บจก. สยามโลจิสติกส์ ฟลีท',
  },
  {
    id: 'DRV-209',
    username: 'drv209',
    password: '1234',
    name: 'วิทยา มั่นคง',
    role: 'DRIVER',
    assigned_vehicle_id: '71-8890',
    company_name: 'บจก. สยามโลจิสติกส์ ฟลีท',
  },
  {
    id: 'DRV-317',
    username: 'drv317',
    password: '1234',
    name: 'ประเสริฐ ก้าวหน้า',
    role: 'DRIVER',
    assigned_vehicle_id: '72-4501',
    company_name: 'บจก. สยามโลจิสติกส์ ฟลีท',
  },
];

export function loadAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed.id || !parsed.role || !parsed.name || !parsed.username) {
      return null;
    }
    return parsed as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuthUser(user: AuthUser): void {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthUser(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function authenticateUser(username: string, password: string): AuthUser | null {
  const normalizedUser = username.trim().toLowerCase();
  const matched = DEMO_USERS.find(
    (u) => u.username.toLowerCase() === normalizedUser && u.password === password,
  );
  if (!matched) return null;
  const { password: _pwd, ...safeUser } = matched;
  return safeUser;
}
