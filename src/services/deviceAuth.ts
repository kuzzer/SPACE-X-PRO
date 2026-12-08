import { Member, TrustedAdminDevice } from '../types.ts';
import { getOrCreateDeviceIdentity, signDeviceChallenge } from './deviceKey.ts';

export const DEFAULT_ADMIN_IP = 'Cryptographic Key';
export const AUTHORIZED_ADMIN_IP = DEFAULT_ADMIN_IP;

let activeFirebaseIdToken: string | null = null;
let activeRoleToken: string | null = null;

export function setDeviceAuthToken(token: string | null): void {
  activeFirebaseIdToken = token;
}

export function setAdminRoleToken(token: string | null): void {
  activeRoleToken = token;
}

export function getAdminRoleToken(): string | null {
  return activeRoleToken;
}

function buildAuthHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (activeFirebaseIdToken) headers['Authorization'] = `Bearer ${activeFirebaseIdToken}`;
  if (activeRoleToken) headers['X-Hub-Role-Token'] = activeRoleToken;
  return headers;
}

export interface DeviceIpStatus {
  ip: string;
  deviceId?: string;
  fingerprint?: string;
  deviceName?: string;
  status?: 'VERIFIED' | 'AUTO_ENROLL_READY' | 'UNRECOGNIZED';
  autoEnrollAvailable?: boolean;
  canRecoverAsOwner?: boolean;
  enrolledDevicesCount?: number;
  UARC?: string;
  authorizedAdminIp?: string;
  isAuthorizedAdminDevice: boolean;
}

async function detectPublicIpv4BestEffort(): Promise<string> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1800);
    const res = await fetch('https://api4.ipify.org?format=json', {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data.ip && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(data.ip.trim())) {
        return data.ip.trim();
      }
    }
  } catch {
    // Ignore IP detection failures (IP no longer blocks login)
  }
  return '';
}

async function obtainSignedDeviceProof() {
  const chRes = await fetch('/api/auth/device-challenge', {
    method: 'POST',
    headers: buildAuthHeaders(true),
    body: JSON.stringify({}),
  });
  if (!chRes.ok) {
    throw new Error('Failed to obtain device verification challenge.');
  }
  const { challenge } = (await chRes.json()) as { challenge: string };
  const signed = await signDeviceChallenge(challenge);
  return { ...signed, challenge };
}

/**
 * Verifies this browser's cryptographic ECDSA hardware identity against the backend
 * (immune to dynamic public IP rotations). Also gathers current IPv4 purely for audit display.
 */
export async function fetchClientPublicIp(): Promise<DeviceIpStatus> {
  let detectedIp = '';
  let localIdentity: {
    deviceId: string;
    fingerprint: string;
    deviceName: string;
  } | null = null;

  try {
    const [ipRes, idRes] = await Promise.all([
      detectPublicIpv4BestEffort(),
      getOrCreateDeviceIdentity().catch(() => null),
    ]);
    detectedIp = ipRes;
    localIdentity = idRes;
  } catch {
    // Continue gracefully
  }

  if (activeFirebaseIdToken && localIdentity) {
    try {
      const signedProof = await obtainSignedDeviceProof();
      const verifyRes = await fetch('/api/auth/device-verify', {
        method: 'POST',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          ...signedProof,
          clientReportedIp: detectedIp || undefined,
        }),
      });
      if (verifyRes.ok) {
        const data = await verifyRes.json();
        const serverIp =
          !detectedIp && data.ip && data.ip !== '127.0.0.1' && data.ip !== '::1'
            ? data.ip
            : detectedIp;
        return {
          ip: serverIp || 'Dynamic IP',
          deviceId: data.deviceId || localIdentity.deviceId,
          fingerprint: data.fingerprint || localIdentity.fingerprint,
          deviceName: data.deviceName || localIdentity.deviceName,
          status: data.status,
          autoEnrollAvailable: Boolean(data.autoEnrollAvailable),
          canRecoverAsOwner: Boolean(data.canRecoverAsOwner),
          enrolledDevicesCount: Number(data.enrolledDevicesCount || 0),
          UARC: data.fingerprint || localIdentity.fingerprint,
          isAuthorizedAdminDevice: Boolean(data.isAuthorizedAdminDevice),
        };
      }
    } catch {
      // Fallback cleanly to client-ip check if challenge fails transiently
    }
  }

  if (activeFirebaseIdToken) {
    try {
      const qs = localIdentity ? `?deviceId=${encodeURIComponent(localIdentity.deviceId)}` : '';
      const res = await fetch(`/api/auth/client-ip${qs}`, {
        headers: buildAuthHeaders(false),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          ip: detectedIp || data.ip || 'Dynamic IP',
          deviceId: localIdentity?.deviceId,
          fingerprint: localIdentity?.fingerprint,
          deviceName: localIdentity?.deviceName,
          enrolledDevicesCount: Number(data.enrolledDevicesCount || 0),
          UARC: localIdentity?.fingerprint || data.UARC,
          isAuthorizedAdminDevice: Boolean(data.isAuthorizedAdminDevice),
        };
      }
    } catch {
      // ignore
    }
  }

  return {
    ip: detectedIp || 'Unknown',
    deviceId: localIdentity?.deviceId,
    fingerprint: localIdentity?.fingerprint,
    deviceName: localIdentity?.deviceName,
    UARC: localIdentity?.fingerprint,
    isAuthorizedAdminDevice: false,
  };
}

export async function fetchAdminStatus(): Promise<{
  passcodeConfigured: boolean;
  isBootstrappedAdmin: boolean;
  enrolledDevicesCount?: number;
}> {
  if (!activeFirebaseIdToken) {
    return { passcodeConfigured: true, isBootstrappedAdmin: false };
  }
  const res = await fetch('/api/auth/admin-status', {
    headers: buildAuthHeaders(false),
  });
  if (!res.ok) {
    return { passcodeConfigured: true, isBootstrappedAdmin: false };
  }
  return res.json();
}

export interface AdminLoginResult {
  success: boolean;
  authorized: boolean;
  needsSetup?: boolean;
  autoEnrolled?: boolean;
  canRecoverAsOwner?: boolean;
  deviceId?: string;
  fingerprint?: string;
  trustedDevices?: TrustedAdminDevice[];
  roleToken?: string;
  UARC?: string;
  firebaseConsoleUrl?: string;
  error?: string;
  message?: string;
  detectedIp?: string;
}

export async function setupAdminPasscode(
  passcode: string,
  clientReportedIp?: string,
  pairingCode?: string
): Promise<AdminLoginResult> {
  if (!activeFirebaseIdToken) {
    return {
      success: false,
      authorized: false,
      error: 'AUTH_REQUIRED',
      message: 'Please sign in with Google first.',
    };
  }
  try {
    const signedProof = await obtainSignedDeviceProof();
    const res = await fetch('/api/auth/admin-setup', {
      method: 'POST',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({
        passcode,
        pairingCode: pairingCode?.trim() || undefined,
        clientReportedIp,
        clientReportedIpv4: clientReportedIp,
        ...signedProof,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        authorized: data.authorized !== false,
        error: data.error || 'SETUP_FAILED',
        message: data.message || 'Failed to configure administrator passcode.',
        detectedIp: data.detectedIp,
      };
    }
    if (data.roleToken) {
      activeRoleToken = data.roleToken;
    }
    return {
      success: true,
      authorized: true,
      autoEnrolled: Boolean(data.autoEnrolled),
      deviceId: data.deviceId,
      fingerprint: data.fingerprint,
      roleToken: data.roleToken,
      firebaseConsoleUrl: data.firebaseConsoleUrl,
      message: data.message,
    };
  } catch {
    return {
      success: false,
      authorized: false,
      error: 'NETWORK_ERROR',
      message: 'Unable to communicate with cryptographic device authorization service.',
    };
  }
}

export async function authenticateAdminDevice(
  username: string,
  password: string,
  clientReportedIp?: string,
  options?: {
    pairingCode?: string;
    recoveryAuthorize?: boolean;
  }
): Promise<AdminLoginResult> {
  if (!activeFirebaseIdToken) {
    return {
      success: false,
      authorized: false,
      error: 'AUTH_REQUIRED',
      message: 'Please sign in with your verified Google account first.',
    };
  }

  try {
    const signedProof = await obtainSignedDeviceProof();
    const res = await fetch('/api/auth/admin-login', {
      method: 'POST',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({
        username,
        password,
        pairingCode: options?.pairingCode?.trim() || undefined,
        recoveryAuthorize: Boolean(options?.recoveryAuthorize),
        clientReportedIp,
        clientReportedIpv4: clientReportedIp,
        ...signedProof,
      }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      return {
        success: false,
        authorized: data.authorized !== false,
        needsSetup: Boolean(data.needsSetup),
        canRecoverAsOwner: Boolean(data.canRecoverAsOwner),
        fingerprint: data.fingerprint,
        error: data.error || 'AUTH_FAILED',
        message:
          data.message ||
          'Device Unauthorized: Unrecognized hardware key. Access denied.',
        detectedIp: data.detectedIp,
      };
    }

    if (data.roleToken) {
      activeRoleToken = data.roleToken;
    }

    return {
      success: true,
      authorized: true,
      autoEnrolled: Boolean(data.autoEnrolled),
      deviceId: data.deviceId,
      fingerprint: data.fingerprint,
      trustedDevices: data.trustedDevices,
      roleToken: data.roleToken,
      firebaseConsoleUrl: data.firebaseConsoleUrl,
      message: data.message || 'Cryptographic hardware key and credentials verified.',
    };
  } catch {
    return {
      success: false,
      authorized: false,
      error: 'NETWORK_ERROR',
      message: 'Unable to communicate with cryptographic device authorization service.',
    };
  }
}

export async function fetchTrustedDevices(): Promise<{
  devices: TrustedAdminDevice[];
  currentIp: string;
}> {
  const res = await fetch('/api/auth/admin-devices', {
    headers: buildAuthHeaders(false),
  });
  if (!res.ok) {
    throw new Error('Unable to load trusted admin devices.');
  }
  return res.json();
}

export async function generateDevicePairingCode(): Promise<{
  code: string;
  expiresAt: number;
  expiresInSeconds: number;
}> {
  const res = await fetch('/api/auth/admin-devices/pairing-code', {
    method: 'POST',
    headers: buildAuthHeaders(true),
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    throw new Error('Unable to generate device pairing code.');
  }
  return res.json();
}

export async function revokeTrustedDevice(deviceId: string): Promise<TrustedAdminDevice[]> {
  const res = await fetch(`/api/auth/admin-devices/${encodeURIComponent(deviceId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(false),
  });
  if (!res.ok) {
    throw new Error('Failed to revoke trusted device.');
  }
  const data = await res.json();
  return data.devices || [];
}

export interface StudentLoginResult {
  success: boolean;
  member?: Member;
  roleToken?: string;
  onlineMembers?: Record<string, boolean>;
  error?: string;
  message?: string;
}

export async function authenticateStudentDevice(
  username: string,
  password: string
): Promise<StudentLoginResult> {
  if (!activeFirebaseIdToken) {
    return {
      success: false,
      error: 'AUTH_REQUIRED',
      message: 'Please sign in with your verified Google account first.',
    };
  }

  try {
    const res = await fetch('/api/auth/student-login', {
      method: 'POST',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || 'INVALID_CREDENTIALS',
        message: data.message || 'Invalid username or passcode.',
      };
    }
    if (data.roleToken) {
      activeRoleToken = data.roleToken;
    }
    return {
      success: true,
      member: data.member,
      roleToken: data.roleToken,
      onlineMembers: data.onlineMembers,
    };
  } catch {
    return {
      success: false,
      error: 'NETWORK_ERROR',
      message: 'Unable to verify credentials right now.',
    };
  }
}
