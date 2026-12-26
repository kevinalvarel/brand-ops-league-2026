export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export interface AccessibleBrand {
  id: string;
  name: string;
  bio: string | null;
  logoUrl: string | null;
  toneOfVoice: string | null;
  automationPaused: boolean;
  isGuestDemo: boolean;
}

export interface SessionContext {
  sessionId: string;
  isGuest: boolean;
  expiresAt: string;
  user: SessionUser | null;
  brands: AccessibleBrand[];
  activeBrandId: string | null;
}

