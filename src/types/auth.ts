export type Role = 'patient' | 'doctor' | 'receptionist' | 'admin';

export interface AuthUser {
  sub: string;
  role: Role;
  facilityId: string | null;
}