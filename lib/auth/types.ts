import type { BrandColors, ChannelProfiles } from "@/db/schema/brands";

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
  industry: string | null;
  companySize: string | null;
  websiteUrl: string | null;
  businessEmail: string | null;
  businessPhone: string | null;
  location: string | null;
  targetAudience: string | null;
  primaryChannels: string[];
  colors: BrandColors;
  toneOfVoice: string | null;
  channelProfiles: ChannelProfiles;
  autoReplyApprovedAt: string | null;
  automationPaused: boolean;
  isGuestDemo: boolean;
  onboardingCompletedAt: string | null;
}

export interface SessionContext {
  sessionId: string;
  isGuest: boolean;
  expiresAt: string;
  user: SessionUser | null;
  brands: AccessibleBrand[];
  activeBrandId: string | null;
}
