import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { AuthTokenPayload } from "../api/api";
import {
  currentAuthPayload,
  fetchCategories,
  fetchOrganization,
  fetchOrganizationStores,
  loginWithPassword,
  loginWithPin,
  logout as apiLogout,
  pinLoginDirectory,
  registerOrganization,
} from "../api/api";
import type { ApiCategory, ApiStore } from "../api/types";

interface StaffDirectoryEntry {
  id: string;
  full_name: string;
  display_name: string | null;
}

interface AppDataValue {
  auth: AuthTokenPayload | null;
  store: ApiStore | null;
  businessType: string | null;
  categories: ApiCategory[];
  loading: boolean;
  error: string | null;
  loginPassword: (email: string, password: string) => Promise<void>;
  register: (params: {
    organizationName: string;
    businessType: "retail" | "restaurant" | "salon" | "repair";
    storeName: string;
    fullName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  loadPinDirectory: (organizationId: string) => Promise<StaffDirectoryEntry[]>;
  loginPin: (organizationId: string, userId: string, pin: string) => Promise<void>;
  logout: () => void;
  refreshCategories: () => Promise<void>;
}

const AppDataContext = createContext<AppDataValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<AuthTokenPayload | null>(() => currentAuthPayload());
  const [store, setStore] = useState<ApiStore | null>(null);
  const [businessType, setBusinessType] = useState<string | null>(null);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrgData = useCallback(async (payload: AuthTokenPayload) => {
    setLoading(true);
    setError(null);
    try {
      const [org, stores, cats] = await Promise.all([
        fetchOrganization(payload.organizationId),
        fetchOrganizationStores(payload.organizationId),
        fetchCategories(),
      ]);
      setBusinessType(org.business_type);
      setStore(stores[0] ?? null);
      setCategories(cats);
    } catch (err: any) {
      setError(err.message ?? "Failed to load organization data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (auth) {
      loadOrgData(auth);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.organizationId, auth?.userId]);

  const loginPassword = useCallback(async (email: string, password: string) => {
    setError(null);
    try {
      const payload = await loginWithPassword(email, password);
      setAuth(payload);
    } catch (err: any) {
      setError(err.message ?? "Login failed");
      throw err;
    }
  }, []);

  const register = useCallback(async (params: Parameters<AppDataValue["register"]>[0]) => {
    setError(null);
    try {
      const payload = await registerOrganization(params);
      setAuth(payload);
    } catch (err: any) {
      setError(err.message ?? "Registration failed");
      throw err;
    }
  }, []);

  const loadPinDirectory = useCallback(async (organizationId: string) => {
    return pinLoginDirectory(organizationId);
  }, []);

  const loginPin = useCallback(async (organizationId: string, userId: string, pin: string) => {
    setError(null);
    try {
      const payload = await loginWithPin(organizationId, userId, pin);
      setAuth(payload);
    } catch (err: any) {
      setError(err.message ?? "PIN login failed");
      throw err;
    }
  }, []);

  const logout = useCallback(() => {
    apiLogout();
    setAuth(null);
    setStore(null);
    setBusinessType(null);
    setCategories([]);
  }, []);

  const refreshCategories = useCallback(async () => {
    const cats = await fetchCategories();
    setCategories(cats);
  }, []);

  const value = useMemo(
    () => ({
      auth,
      store,
      businessType,
      categories,
      loading,
      error,
      loginPassword,
      register,
      loadPinDirectory,
      loginPin,
      logout,
      refreshCategories,
    }),
    [
      auth,
      store,
      businessType,
      categories,
      loading,
      error,
      loginPassword,
      register,
      loadPinDirectory,
      loginPin,
      logout,
      refreshCategories,
    ]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used within AppDataProvider");
  return ctx;
}
