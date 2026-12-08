import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { onAuthStateChanged, onIdTokenChanged, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  signInWithGoogle as googlePopupSignIn,
  signOutFirebase as firebaseSignOut,
  testConnection,
  BOOTSTRAPPED_ADMIN_EMAIL,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../services/firebase.ts';
import { hubSync } from '../services/hubSync.ts';
import { setDeviceAuthToken } from '../services/deviceAuth.ts';

interface FirebaseContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  idToken: string | null;
  isEmailVerified: boolean;
  isBootstrappedAdmin: boolean;
  isAuthBusy: boolean;
  authError: string;
  quotaExceeded: boolean;
  reportQuotaExceeded: () => void;
  dismissQuotaNotice: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutFirebase: () => Promise<void>;
  refreshToken: () => Promise<string | null>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const bootTestedRef = useRef(false);

  const reportQuotaExceeded = useCallback(() => {
    setQuotaExceeded(true);
  }, []);

  const dismissQuotaNotice = useCallback(() => {
    setQuotaExceeded(false);
  }, []);

  const syncUserProfile = useCallback(async (user: User, force = false) => {
    if (!user.emailVerified) return;
    const sessionKey = `apex_profile_synced_${user.uid}`;
    try {
      if (!force && typeof window !== 'undefined' && sessionStorage.getItem(sessionKey) === '1') {
        return;
      }
      const userRef = doc(firestoreDb, 'users', user.uid);
      const snap = await getDoc(userRef);
      const cleanName = (user.displayName || user.email || 'Student').slice(0, 120);
      const nowIso = new Date().toISOString();

      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: cleanName,
          role: 'student',
          lastSeenAt: nowIso,
        });
      } else {
        const existing = snap.data() as { displayName?: string };
        // Skip redundant write if profile displayName hasn't changed (saves daily write units)
        if (existing?.displayName !== cleanName) {
          await setDoc(
            userRef,
            {
              displayName: cleanName,
              lastSeenAt: nowIso,
            },
            { merge: true }
          );
        }
      }

      if (typeof window !== 'undefined') {
        sessionStorage.setItem(sessionKey, '1');
      }
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        setQuotaExceeded(true);
        return;
      }
      // Non-fatal profile touch for genuine rule issues
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      } catch {
        // already logged
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    const unsubAuth = onAuthStateChanged(firebaseAuth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);

      if (user && user.emailVerified) {
        try {
          const token = await user.getIdToken();
          if (!active) return;
          setIdToken(token);
          hubSync.setFirebaseToken(token);
          setDeviceAuthToken(token);
          if (!bootTestedRef.current) {
            bootTestedRef.current = true;
            await testConnection();
          }
          await syncUserProfile(user);
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            setQuotaExceeded(true);
          } else {
            console.warn('[FirebaseProvider] Token/connection check note:', err);
          }
        }
      } else {
        setIdToken(null);
        hubSync.setFirebaseToken(null);
        setDeviceAuthToken(null);
      }
      if (active) setAuthReady(true);
    });

    const unsubToken = onIdTokenChanged(firebaseAuth, async (user) => {
      if (!active) return;
      if (user && user.emailVerified) {
        try {
          const token = await user.getIdToken();
          if (!active) return;
          setIdToken(token);
          hubSync.setFirebaseToken(token);
          setDeviceAuthToken(token);
        } catch {
          // ignore transient token refresh failure
        }
      } else {
        setIdToken(null);
        hubSync.setFirebaseToken(null);
        setDeviceAuthToken(null);
      }
    });

    return () => {
      active = false;
      unsubAuth();
      unsubToken();
    };
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setIsAuthBusy(true);
    setAuthError('');
    try {
      const user = await googlePopupSignIn();
      if (!user.emailVerified) {
        setAuthError('Your Google account email must be verified before accessing the database.');
        await firebaseSignOut();
        return null;
      }
      const token = await user.getIdToken(true);
      setFirebaseUser(user);
      setIdToken(token);
      hubSync.setFirebaseToken(token);
      setDeviceAuthToken(token);
      await syncUserProfile(user, true);
      return user;
    } catch (err: any) {
      const msg =
        err?.code === 'auth/popup-closed-by-user'
          ? 'Google sign-in popup was closed before completing authentication.'
          : err?.message || 'Google sign-in failed. Please try again.';
      setAuthError(msg);
      return null;
    } finally {
      setIsAuthBusy(false);
    }
  }, [syncUserProfile]);

  const signOutFirebase = useCallback(async () => {
    await firebaseSignOut();
    setFirebaseUser(null);
    setIdToken(null);
    hubSync.setFirebaseToken(null);
    setDeviceAuthToken(null);
    hubSync.setRoleToken(null);
  }, []);

  const refreshToken = useCallback(async (): Promise<string | null> => {
    const user = firebaseAuth.currentUser;
    if (!user || !user.emailVerified) return null;
    const token = await user.getIdToken(true);
    setIdToken(token);
    hubSync.setFirebaseToken(token);
    setDeviceAuthToken(token);
    return token;
  }, []);

  const isEmailVerified = Boolean(firebaseUser?.emailVerified);
  const isBootstrappedAdmin = Boolean(
    isEmailVerified && firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        idToken,
        isEmailVerified,
        isBootstrappedAdmin,
        isAuthBusy,
        authError,
        quotaExceeded,
        reportQuotaExceeded,
        dismissQuotaNotice,
        signInWithGoogle,
        signOutFirebase,
        refreshToken,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
