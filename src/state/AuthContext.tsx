import { createContext, useContext, useEffect, useState } from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  GoogleAuthProvider
} from "firebase/auth";
import { collection, doc, getDocs, setDoc } from "firebase/firestore";
import { auth, db, googleProvider } from "../firebase";

/** The primary owner — always allowed, cannot be removed */
export const OWNER_EMAIL = "wimukthibw@gmail.com";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        try {
          const snap = await getDocs(collection(db, "allowedUsers"));
          const allowedEmails = snap.docs.map((d) => d.id);

          if (snap.empty && u.email === OWNER_EMAIL) {
            // ── First-run: auto-seed the owner ──
            await setDoc(doc(db, "allowedUsers", OWNER_EMAIL), {
              email: OWNER_EMAIL,
              displayName: u.displayName ?? "",
              addedAt: Date.now()
            });
            setUser(u);
            setAuthError(null);
          } else if (allowedEmails.includes(u.email ?? "")) {
            // ── Email in whitelist ──
            setUser(u);
            setAuthError(null);
          } else {
            // ── Not authorised ──
            await signOut(auth);
            setAuthError(
              `"${u.email}" is not authorised to access this app. ` +
              `Contact an admin to request access.`
            );
            setUser(null);
          }
        } catch (err) {
          // Fail open on network error so the owner is never locked out
          console.error("Whitelist check failed:", err);
          setUser(u);
          setAuthError(null);
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const provider = googleProvider ?? new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const signOutUser = async () => {
    await signOut(auth);
    setAuthError(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, authError, signInWithGoogle, signOutUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
